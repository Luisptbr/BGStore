import { describe, expect, it, vi } from "vitest";
import type { CartView, CouponRecord, ICartRepository, ICouponRepository } from "@core/application/ports/cart.ports";
import type {
  AddressRecord,
  CreateAtomicOrderInput,
  GatewayPaymentDetails,
  IAddressRepository,
  IOrderRepository,
  IPaymentGateway,
  IWebhookEventRepository,
  OrderRecord,
} from "@core/application/ports/checkout.ports";
import { CreateCheckoutOrderUseCase } from "@core/application/use-cases/checkout/create-checkout-order.use-case";
import {
  ExpirePendingOrdersUseCase,
  ProcessPaymentWebhookUseCase,
} from "@core/application/use-cases/checkout/process-payment-webhook.use-case";
import { ValidateCouponUseCase } from "@core/application/use-cases/coupons/validate-coupon.use-case";
import { CalculateShippingUseCase } from "@core/application/use-cases/shipping/calculate-shipping.use-case";
import { EmailNotVerifiedError } from "@core/domain/errors/auth-errors";
import { DomainError } from "@core/domain/errors/domain-error";
import { InMemoryRateLimiter } from "@infra/security/rate-limiter";
import { MelhorEnvioShippingProvider } from "@infra/shipping/melhor-envio.provider";
import { createCheckoutSchema } from "@infra/validation/checkout.schemas";
import {
  FakeTurnstileVerifier,
  InMemoryAuditLogRepository,
  InMemoryUserRepository,
} from "@tests/fakes/auth.fakes";

class InMemoryOrderRepo implements IOrderRepository {
  public readonly orders = new Map<string, OrderRecord>();
  public confirmedOrders: string[] = [];
  public cancelledOrders: string[] = [];

  public async findByIdempotencyKey(userId: string, key: string): Promise<OrderRecord | null> {
    for (const order of this.orders.values()) {
      if (order.userId === userId && order.idempotencyKey === key) {
        return { ...order };
      }
    }
    return null;
  }

  public async findById(orderId: string): Promise<OrderRecord | null> {
    const order = this.orders.get(orderId);
    return order ? { ...order } : null;
  }

  public async findByExternalPaymentId(extId: string): Promise<OrderRecord | null> {
    for (const order of this.orders.values()) {
      if (order.externalPaymentId === extId) {
        return { ...order };
      }
    }
    return null;
  }

  public async createOrderWithAtomicReservation(
    input: CreateAtomicOrderInput,
  ): Promise<OrderRecord> {
    const order: OrderRecord = {
      id: `ord-${this.orders.size + 1}`,
      orderNumber: input.orderNumber,
      userId: input.userId,
      status: "PENDING_PAYMENT",
      paymentStatus: "PENDING",
      paymentMethod: input.paymentMethod,
      paymentProvider: input.paymentProvider,
      externalPaymentId: null,
      idempotencyKey: input.idempotencyKey,
      subtotalCents: input.subtotalCents,
      discountCents: input.discountCents,
      shippingCents: input.shippingCents,
      totalCents: input.totalCents,
      couponId: input.couponId,
      couponCodeSnapshot: input.couponCodeSnapshot,
      shippingCarrier: input.shippingCarrier,
      shippingService: input.shippingService,
      shippingEstimatedDays: input.shippingEstimatedDays,
      trackingCode: null,
      paymentExpiresAt: input.paymentExpiresAt,
      paidAt: null,
      createdAt: new Date(),
    };
    this.orders.set(order.id, order);
    return { ...order };
  }

  public async attachExternalPayment(orderId: string, externalPaymentId: string): Promise<void> {
    const order = this.orders.get(orderId);
    if (order) {
      order.externalPaymentId = externalPaymentId;
    }
  }

  public async confirmOrderPaid(
    orderId: string,
    externalPaymentId: string,
    paidAt: Date,
  ): Promise<boolean> {
    const order = this.orders.get(orderId);
    if (!order || order.status !== "PENDING_PAYMENT") {
      return false;
    }
    order.status = "PAID";
    order.paymentStatus = "APPROVED";
    order.externalPaymentId = externalPaymentId;
    order.paidAt = paidAt;
    this.confirmedOrders.push(orderId);
    return true;
  }

  public async cancelPendingOrderAndReleaseStock(
    orderId: string,
    nextStatus: "CANCELLED" | "EXPIRED",
    nextPaymentStatus: "REJECTED" | "CANCELLED",
  ): Promise<boolean> {
    const order = this.orders.get(orderId);
    if (!order || order.status !== "PENDING_PAYMENT") {
      return false;
    }
    order.status = nextStatus;
    order.paymentStatus = nextPaymentStatus;
    this.cancelledOrders.push(orderId);
    return true;
  }

  public async markOrderRefundedOrChargeback(
    orderId: string,
    nextStatus: "REFUNDED",
    nextPaymentStatus: "REFUNDED" | "CHARGEBACK",
  ): Promise<void> {
    const order = this.orders.get(orderId);
    if (order) {
      order.status = nextStatus;
      order.paymentStatus = nextPaymentStatus;
    }
  }

  public async findExpiredPendingOrderIds(now: Date): Promise<string[]> {
    return Array.from(this.orders.values())
      .filter(
        (o) =>
          o.status === "PENDING_PAYMENT" &&
          o.paymentExpiresAt !== null &&
          o.paymentExpiresAt.getTime() <= now.getTime(),
      )
      .map((o) => o.id);
  }
}

describe("Checkout Zero Trust, Compensação de Gateway e Webhooks", () => {
  function setupCheckout(options?: { failGateway?: boolean; verifiedUser?: boolean }) {
    const userRepo = new InMemoryUserRepository();
    const orderRepo = new InMemoryOrderRepo();
    const auditLogRepo = new InMemoryAuditLogRepository();
    const rateLimiter = new InMemoryRateLimiter();
    const turnstileVerifier = new FakeTurnstileVerifier();

    const cartView: CartView = {
      id: "cart-1",
      subtotalCents: 20000,
      totalItems: 1,
      items: [
        {
          variantId: "var-1",
          productId: "prod-1",
          productName: "Oversized Samurai",
          productSlug: "oversized-samurai",
          sku: "CHB-SAM-G",
          size: "G",
          colorName: "Preto",
          imageUrl: null,
          unitPriceCents: 20000,
          quantity: 1,
          lineTotalCents: 20000,
          availableStock: 5,
          weightGrams: 350,
          widthCm: 25,
          heightCm: 5,
          lengthCm: 30,
        },
      ],
    };

    const clearCartMock = vi.fn(async () => undefined);
    const cartRepo: ICartRepository = {
      findByUserId: vi.fn(async () => cartView),
      findByGuestTokenHash: vi.fn(async () => null),
      getOrCreateForUser: vi.fn(async () => "cart-1"),
      getOrCreateForGuest: vi.fn(async () => "cart-1"),
      findVariantSnapshot: vi.fn(async () => null),
      upsertItem: vi.fn(async () => undefined),
      removeItem: vi.fn(async () => undefined),
      clearCart: clearCartMock,
      mergeGuestCartIntoUserCart: vi.fn(async () => undefined),
    };

    const address: AddressRecord = {
      id: "11111111-1111-4111-8111-111111111111",
      userId: "",
      label: "Casa",
      recipient: 'Luis "BG"',
      zipCode: "01001000",
      street: "Praça da Sé",
      number: "100",
      complement: null,
      neighborhood: "Sé",
      city: "São Paulo",
      state: "SP",
      isDefault: true,
    };

    const addressRepo: IAddressRepository = {
      listByUser: vi.fn(async () => [address]),
      findByIdForUser: vi.fn(async (id, uid) =>
        id === address.id && uid === address.userId ? address : null,
      ),
      createForUser: vi.fn(async () => address),
      deleteForUser: vi.fn(async () => true),
    };

    const coupon: CouponRecord = {
      id: "cp-1",
      code: "DROP10",
      description: "10% OFF",
      discountType: "PERCENTAGE",
      discountValue: 10,
      minOrderCents: 10000,
      maxDiscountCents: 5000,
      maxUses: 100,
      maxUsesPerUser: 1,
      currentUses: 0,
      startsAt: null,
      expiresAt: null,
      isActive: true,
    };

    const couponRepo: ICouponRepository = {
      findByCode: vi.fn(async (c) => (c === "DROP10" ? coupon : null)),
      countUserRedemptions: vi.fn(async () => 0),
    };

    const validateCoupon = new ValidateCouponUseCase({
      couponRepo,
      rateLimiter,
      turnstileVerifier,
    });

    const calculateShipping = new CalculateShippingUseCase(
      new MelhorEnvioShippingProvider({ allowLocalFallback: true }),
      "01001000",
    );

    const paymentGateway: IPaymentGateway = {
      providerName: "MERCADO_PAGO",
      createPayment: vi.fn(async () => {
        if (options?.failGateway) {
          throw new DomainError("Gateway offline", "PAYMENT_CREATION_FAILED", 502);
        }
        return {
          externalPaymentId: "mp-pay-999",
          provider: "MERCADO_PAGO",
          status: "PENDING" as const,
          pixQrCode: "000201PIX",
        };
      }),
      fetchPaymentDetails: vi.fn(async (): Promise<GatewayPaymentDetails> => ({
        externalPaymentId: "mp-pay-999",
        externalReference: "ord-1",
        status: "APPROVED",
        amountCents: 19890,
      })),
    };

    const createCheckout = new CreateCheckoutOrderUseCase({
      userRepo,
      cartRepo,
      addressRepo,
      orderRepo,
      auditLogRepo,
      validateCoupon,
      calculateShipping,
      paymentGateway,
      rateLimiter,
      turnstileVerifier,
    });

    return {
      userRepo,
      orderRepo,
      auditLogRepo,
      address,
      clearCartMock,
      paymentGateway,
      createCheckout,
    };
  }

  it("deve rejeitar payload tentando manipular preços ou totais no schema Zod .strict()", () => {
    const parsed = createCheckoutSchema.safeParse({
      addressId: "11111111-1111-4111-8111-111111111111",
      shippingServiceId: "correios-pac",
      paymentMethod: "PIX",
      idempotencyKey: "idem-key-1234567890",
      totalCents: 1, // tentativa de adulteração!
    });

    expect(parsed.success).toBe(false);
  });

  it("deve bloquear checkout de usuário com emailVerified=null", async () => {
    const { userRepo, address, createCheckout } = setupCheckout();
    const user = await userRepo.create({
      name: "Pendente",
      email: "pendente@chatuba.com",
      passwordHash: "hash",
    });
    address.userId = user.id;

    await expect(
      createCheckout.execute({
        userId: user.id,
        addressId: address.id,
        shippingServiceId: "correios-pac",
        paymentMethod: "PIX",
        idempotencyKey: "idem-unverified-001",
        ipAddress: "10.0.0.1",
      }),
    ).rejects.toThrow(EmailNotVerifiedError);
  });

  it("deve recalcular tudo no servidor (subtotal - cupom + frete) e compensar se gateway falhar", async () => {
    // Caso 1: Sucesso com recálculo server-side (20000 - 2000 + 1890 = 19890)
    const okCtx = setupCheckout();
    const verified = await okCtx.userRepo.create({
      name: 'Luis "BG"',
      email: "luis@chatuba.com",
      passwordHash: "hash",
    });
    await okCtx.userRepo.markEmailVerified(verified.id, new Date());
    okCtx.address.userId = verified.id;

    const result = await okCtx.createCheckout.execute({
      userId: verified.id,
      addressId: okCtx.address.id,
      shippingServiceId: "correios-pac",
      paymentMethod: "PIX",
      couponCode: "DROP10",
      idempotencyKey: "idem-ok-1234567890",
      ipAddress: "10.0.0.2",
    });

    expect(result.order.subtotalCents).toBe(20000);
    expect(result.order.discountCents).toBe(2000);
    expect(result.order.shippingCents).toBe(1890);
    expect(result.order.totalCents).toBe(19890);
    expect(okCtx.clearCartMock).toHaveBeenCalledTimes(1);

    // Caso 2: Falha no gateway aciona compensação liberando reserva de estoque
    const failCtx = setupCheckout({ failGateway: true });
    const user2 = await failCtx.userRepo.create({
      name: "Cliente 2",
      email: "c2@chatuba.com",
      passwordHash: "hash",
    });
    await failCtx.userRepo.markEmailVerified(user2.id, new Date());
    failCtx.address.userId = user2.id;

    await expect(
      failCtx.createCheckout.execute({
        userId: user2.id,
        addressId: failCtx.address.id,
        shippingServiceId: "correios-pac",
        paymentMethod: "PIX",
        idempotencyKey: "idem-fail-1234567890",
        ipAddress: "10.0.0.3",
      }),
    ).rejects.toThrow(DomainError);

    expect(failCtx.orderRepo.cancelledOrders).toHaveLength(1);
    expect(
      failCtx.auditLogRepo.entries.some((e) => e.action === "CHECKOUT_GATEWAY_COMPENSATED"),
    ).toBe(true);
  });

  it("deve processar webhook com idempotência, bloquear divergência de valor e expirar pedidos vencidos", async () => {
    const orderRepo = new InMemoryOrderRepo();
    const auditLogRepo = new InMemoryAuditLogRepository();
    const processedEvents = new Set<string>();

    const webhookRepo: IWebhookEventRepository = {
      tryBeginProcessing: async ({ externalEventId }) => {
        if (processedEvents.has(externalEventId)) return "ALREADY_PROCESSED";
        processedEvents.add(externalEventId);
        return "STARTED";
      },
      markProcessed: async () => undefined,
      markFailed: async (eventId) => {
        processedEvents.delete(eventId);
      },
    };

    const order = await orderRepo.createOrderWithAtomicReservation({
      orderNumber: "CHB-2026-AAA111",
      userId: "user-1",
      paymentMethod: "PIX",
      paymentProvider: "MERCADO_PAGO",
      idempotencyKey: "idem-wh-1",
      subtotalCents: 20000,
      discountCents: 0,
      shippingCents: 1890,
      totalCents: 21890,
      couponId: null,
      couponCodeSnapshot: null,
      shippingCarrier: "Correios",
      shippingService: "PAC",
      shippingEstimatedDays: 5,
      shippingAddressSnapshot: {
        label: "Casa",
        recipient: "Luis",
        zipCode: "01001000",
        street: "Rua A",
        number: "1",
        complement: null,
        neighborhood: "Centro",
        city: "SP",
        state: "SP",
      },
      paymentExpiresAt: new Date("2026-12-15T20:00:00Z"),
      items: [],
    });

    // Tentativa fraudulenta: gateway diz que pagou R$ 1,00 em vez de R$ 218,90
    const fraudGateway: IPaymentGateway = {
      providerName: "MERCADO_PAGO",
      createPayment: vi.fn(),
      fetchPaymentDetails: vi.fn(async (): Promise<GatewayPaymentDetails> => ({
        externalPaymentId: "mp-fraud-1",
        externalReference: order.id,
        status: "APPROVED",
        amountCents: 100,
      })),
    };

    const fraudProcessor = new ProcessPaymentWebhookUseCase({
      orderRepo,
      webhookRepo,
      paymentGateway: fraudGateway,
      auditLogRepo,
    });

    await expect(
      fraudProcessor.execute({
        provider: "MERCADO_PAGO",
        externalEventId: "evt-fraud-1",
        eventType: "payment.updated",
        externalPaymentId: "mp-fraud-1",
        payloadHash: "a".repeat(64),
      }),
    ).rejects.toThrow(DomainError);

    expect(auditLogRepo.entries.some((e) => e.action === "WEBHOOK_AMOUNT_MISMATCH")).toBe(true);

    // Webhook legítimo com valor exato aprova o pedido; reenvio do mesmo evento é idempotente
    const legitGateway: IPaymentGateway = {
      providerName: "MERCADO_PAGO",
      createPayment: vi.fn(),
      fetchPaymentDetails: vi.fn(async (): Promise<GatewayPaymentDetails> => ({
        externalPaymentId: "mp-ok-1",
        externalReference: order.id,
        status: "APPROVED",
        amountCents: 21890,
      })),
    };

    const legitProcessor = new ProcessPaymentWebhookUseCase({
      orderRepo,
      webhookRepo,
      paymentGateway: legitGateway,
      auditLogRepo,
    });

    const first = await legitProcessor.execute({
      provider: "MERCADO_PAGO",
      externalEventId: "evt-ok-1",
      eventType: "payment.updated",
      externalPaymentId: "mp-ok-1",
      payloadHash: "b".repeat(64),
    });
    const duplicate = await legitProcessor.execute({
      provider: "MERCADO_PAGO",
      externalEventId: "evt-ok-1",
      eventType: "payment.updated",
      externalPaymentId: "mp-ok-1",
      payloadHash: "b".repeat(64),
    });

    expect(first.outcome).toBe("PROCESSED");
    expect(duplicate.outcome).toBe("ALREADY_PROCESSED");
    expect(orderRepo.confirmedOrders).toEqual([order.id]);

    // Expiração de pedido pendente vencido
    const expiredOrder = await orderRepo.createOrderWithAtomicReservation({
      orderNumber: "CHB-2026-EXP222",
      userId: "user-2",
      paymentMethod: "PIX",
      paymentProvider: "MERCADO_PAGO",
      idempotencyKey: "idem-exp-2",
      subtotalCents: 10000,
      discountCents: 0,
      shippingCents: 1890,
      totalCents: 11890,
      couponId: null,
      couponCodeSnapshot: null,
      shippingCarrier: "Correios",
      shippingService: "PAC",
      shippingEstimatedDays: 5,
      shippingAddressSnapshot: {
        label: "Casa",
        recipient: "Cliente",
        zipCode: "01001000",
        street: "Rua B",
        number: "2",
        complement: null,
        neighborhood: "Centro",
        city: "SP",
        state: "SP",
      },
      paymentExpiresAt: new Date("2026-12-15T19:00:00Z"),
      items: [],
    });

    const expireUseCase = new ExpirePendingOrdersUseCase(
      orderRepo,
      auditLogRepo,
      () => new Date("2026-12-15T20:00:00Z"),
    );

    const expireResult = await expireUseCase.execute();
    expect(expireResult.expiredCount).toBe(1);
    expect(orderRepo.cancelledOrders).toContain(expiredOrder.id);
  });
});
