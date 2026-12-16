import type { IAuditLogRepository } from "@core/application/ports/auth.ports";
import type {
  IOrderRepository,
  IPaymentGateway,
  IWebhookEventRepository,
} from "@core/application/ports/checkout.ports";
import { DomainError } from "@core/domain/errors/domain-error";

export interface ProcessWebhookInput {
  provider: string;
  externalEventId: string;
  eventType: string;
  externalPaymentId: string;
  payloadHash: string;
}

export interface ProcessWebhookOutput {
  outcome: "PROCESSED" | "ALREADY_PROCESSED" | "IGNORED";
}

export interface ProcessWebhookDeps {
  orderRepo: IOrderRepository;
  webhookRepo: IWebhookEventRepository;
  paymentGateway: IPaymentGateway;
  auditLogRepo: IAuditLogRepository;
  nowProvider?: () => Date;
}

/**
 * Processamento idempotente e seguro de Webhooks de pagamento:
 * 1. Idempotência persistida em WebhookEvent
 * 2. Double-check server-to-server no gateway oficial (nunca confia só no corpo do webhook)
 * 3. Conferência estrita de externalReference e valor pago (anti-adulteração)
 * 4. Máquina de estados atômica (baixa definitiva no PAID ou liberação de reserva no CANCELLED/REJECTED)
 * Desenvolvedor: Luis "BG"
 */
export class ProcessPaymentWebhookUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: ProcessWebhookDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: ProcessWebhookInput): Promise<ProcessWebhookOutput> {
    const lock = await this.deps.webhookRepo.tryBeginProcessing({
      provider: input.provider,
      externalEventId: input.externalEventId,
      eventType: input.eventType,
      payloadHash: input.payloadHash,
    });

    if (lock === "ALREADY_PROCESSED") {
      return { outcome: "ALREADY_PROCESSED" };
    }

    try {
      const payment = await this.deps.paymentGateway.fetchPaymentDetails(input.externalPaymentId);

      const order =
        (payment.externalReference
          ? await this.deps.orderRepo.findById(payment.externalReference)
          : null) ??
        (await this.deps.orderRepo.findByExternalPaymentId(payment.externalPaymentId));

      if (!order) {
        await this.deps.webhookRepo.markProcessed(input.externalEventId, this.nowProvider());
        return { outcome: "IGNORED" };
      }

      // Validação crítica de integridade financeira: o valor pago DEVE bater centavo por centavo
      if (payment.status === "APPROVED" && payment.amountCents !== order.totalCents) {
        await this.deps.auditLogRepo.log({
          action: "WEBHOOK_AMOUNT_MISMATCH",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            expectedCents: order.totalCents,
            receivedCents: payment.amountCents,
            externalPaymentId: payment.externalPaymentId,
          },
        });

        throw new DomainError(
          "Divergência entre valor pago no gateway e total do pedido.",
          "PAYMENT_AMOUNT_MISMATCH",
          422,
        );
      }

      const now = this.nowProvider();

      if (payment.status === "APPROVED" && order.status === "PENDING_PAYMENT") {
        await this.deps.orderRepo.confirmOrderPaid(order.id, payment.externalPaymentId, now);
        await this.deps.auditLogRepo.log({
          actorId: order.userId,
          action: "ORDER_PAID",
          entityType: "Order",
          entityId: order.id,
          metadata: { externalPaymentId: payment.externalPaymentId },
        });
      } else if (
        (payment.status === "REJECTED" || payment.status === "CANCELLED") &&
        order.status === "PENDING_PAYMENT"
      ) {
        await this.deps.orderRepo.cancelPendingOrderAndReleaseStock(
          order.id,
          "CANCELLED",
          payment.status,
          now,
        );
        await this.deps.auditLogRepo.log({
          actorId: order.userId,
          action: "ORDER_PAYMENT_CANCELLED",
          entityType: "Order",
          entityId: order.id,
          metadata: { paymentStatus: payment.status },
        });
      } else if (
        (payment.status === "REFUNDED" || payment.status === "CHARGEBACK") &&
        (order.status === "PAID" || order.status === "PREPARING" || order.status === "SHIPPED")
      ) {
        await this.deps.orderRepo.markOrderRefundedOrChargeback(
          order.id,
          "REFUNDED",
          payment.status,
        );
        await this.deps.auditLogRepo.log({
          actorId: order.userId,
          action: payment.status === "CHARGEBACK" ? "ORDER_CHARGEBACK" : "ORDER_REFUNDED",
          entityType: "Order",
          entityId: order.id,
        });
      }

      await this.deps.webhookRepo.markProcessed(input.externalEventId, now);
      return { outcome: "PROCESSED" };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro desconhecido no webhook";
      await this.deps.webhookRepo.markFailed(input.externalEventId, message);
      throw error;
    }
  }
}

/**
 * Job de expiração: libera reservas de estoque e cupons de pedidos Pix/Boleto não pagos no prazo.
 */
export class ExpirePendingOrdersUseCase {
  constructor(
    private readonly orderRepo: IOrderRepository,
    private readonly auditLogRepo: IAuditLogRepository,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public async execute(batchLimit = 50): Promise<{ expiredCount: number }> {
    const now = this.nowProvider();
    const expiredIds = await this.depsOrderIds(now, batchLimit);
    let expiredCount = 0;

    for (const orderId of expiredIds) {
      const released = await this.orderRepo.cancelPendingOrderAndReleaseStock(
        orderId,
        "EXPIRED",
        "CANCELLED",
        now,
      );

      if (released) {
        expiredCount += 1;
        await this.auditLogRepo.log({
          action: "ORDER_EXPIRED_RESERVATION_RELEASED",
          entityType: "Order",
          entityId: orderId,
        });
      }
    }

    return { expiredCount };
  }

  private async depsOrderIds(now: Date, limit: number): Promise<string[]> {
    return this.orderRepo.findExpiredPendingOrderIds(now, limit);
  }
}
