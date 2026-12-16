import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  AddressRecord,
  CreateAddressInput,
  CreateAtomicOrderInput,
  IAddressRepository,
  IOrderRepository,
  IWebhookEventRepository,
  OrderRecord,
} from "@core/application/ports/checkout.ports";
import { DomainError } from "@core/domain/errors/domain-error";

/**
 * Repositórios Prisma para Endereços, Pedidos (com reserva atômica contra overselling) e Webhooks.
 * Desenvolvedor: Luis "BG"
 */

export class PrismaAddressRepository implements IAddressRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async listByUser(userId: string): Promise<AddressRecord[]> {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
  }

  public async findByIdForUser(addressId: string, userId: string): Promise<AddressRecord | null> {
    return this.prisma.address.findFirst({
      where: { id: addressId, userId },
    });
  }

  public async createForUser(userId: string, input: CreateAddressInput): Promise<AddressRecord> {
    return this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: input.label,
          recipient: input.recipient,
          zipCode: input.zipCode,
          street: input.street,
          number: input.number,
          complement: input.complement ?? null,
          neighborhood: input.neighborhood,
          city: input.city,
          state: input.state.toUpperCase(),
          isDefault: Boolean(input.isDefault),
        },
      });
    });
  }

  public async deleteForUser(addressId: string, userId: string): Promise<boolean> {
    const deleted = await this.prisma.address.deleteMany({
      where: { id: addressId, userId },
    });
    return deleted.count > 0;
  }
}

export class PrismaOrderRepository implements IOrderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async findByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
  ): Promise<OrderRecord | null> {
    const order = await this.prisma.order.findFirst({
      where: { userId, idempotencyKey },
    });
    return order ? this.toRecord(order) : null;
  }

  public async findById(orderId: string): Promise<OrderRecord | null> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    return order ? this.toRecord(order) : null;
  }

  public async findByExternalPaymentId(externalPaymentId: string): Promise<OrderRecord | null> {
    const order = await this.prisma.order.findUnique({ where: { externalPaymentId } });
    return order ? this.toRecord(order) : null;
  }

  public async createOrderWithAtomicReservation(
    input: CreateAtomicOrderInput,
  ): Promise<OrderRecord> {
    // Ordenação determinística por variantId previne deadlocks em drops concorridos
    const orderedItems = [...input.items].sort((a, b) => a.variantId.localeCompare(b.variantId));

    const created = await this.prisma.$transaction(async (tx) => {
      for (const item of orderedItems) {
        const affectedRows = await tx.$executeRaw`
          UPDATE product_variants
          SET reserved_quantity = reserved_quantity + ${item.quantity},
              updated_at = NOW()
          WHERE id = ${item.variantId}
            AND is_active = true
            AND (stock_quantity - reserved_quantity) >= ${item.quantity}
        `;

        if (affectedRows !== 1) {
          throw new DomainError(
            `Estoque insuficiente para ${item.productNameSnapshot} (${item.sizeSnapshot}).`,
            "OUT_OF_STOCK",
            409,
          );
        }
      }

      if (input.couponId) {
        const couponRows = await tx.$executeRaw`
          UPDATE coupons
          SET current_uses = current_uses + 1,
              updated_at = NOW()
          WHERE id = ${input.couponId}
            AND is_active = true
            AND (max_uses IS NULL OR current_uses < max_uses)
        `;

        if (couponRows !== 1) {
          throw new DomainError(
            "Este cupom acabou de atingir o limite máximo de usos.",
            "COUPON_EXHAUSTED",
            409,
          );
        }
      }

      const order = await tx.order.create({
        data: {
          orderNumber: input.orderNumber,
          userId: input.userId,
          status: "PENDING_PAYMENT",
          paymentStatus: "PENDING",
          paymentMethod: input.paymentMethod,
          paymentProvider: input.paymentProvider,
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
          shippingAddressSnapshot: input.shippingAddressSnapshot as unknown as Prisma.InputJsonValue,
          paymentExpiresAt: input.paymentExpiresAt,
          items: {
            create: orderedItems.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              productNameSnapshot: item.productNameSnapshot,
              variantSkuSnapshot: item.variantSkuSnapshot,
              sizeSnapshot: item.sizeSnapshot,
              colorSnapshot: item.colorSnapshot,
              imageUrlSnapshot: item.imageUrlSnapshot,
              unitPriceCents: item.unitPriceCents,
              quantity: item.quantity,
              totalPriceCents: item.totalPriceCents,
            })),
          },
        },
      });

      if (input.couponId && input.discountCents > 0) {
        await tx.couponRedemption.create({
          data: {
            couponId: input.couponId,
            userId: input.userId,
            orderId: order.id,
            discountAppliedCents: input.discountCents,
          },
        });
      }

      return order;
    });

    return this.toRecord(created);
  }

  public async attachExternalPayment(orderId: string, externalPaymentId: string): Promise<void> {
    await this.prisma.order.update({
      where: { id: orderId },
      data: { externalPaymentId },
    });
  }

  public async confirmOrderPaid(
    orderId: string,
    externalPaymentId: string,
    paidAt: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: orderId, status: "PENDING_PAYMENT" },
        data: {
          status: "PAID",
          paymentStatus: "APPROVED",
          externalPaymentId,
          paidAt,
        },
      });

      if (updated.count !== 1) {
        return false;
      }

      const items = await tx.orderItem.findMany({
        where: { orderId },
        orderBy: { variantId: "asc" },
      });

      for (const item of items) {
        await tx.$executeRaw`
          UPDATE product_variants
          SET stock_quantity = GREATEST(0, stock_quantity - ${item.quantity}),
              reserved_quantity = GREATEST(0, reserved_quantity - ${item.quantity}),
              updated_at = NOW()
          WHERE id = ${item.variantId}
        `;
      }

      return true;
    });
  }

  public async cancelPendingOrderAndReleaseStock(
    orderId: string,
    nextStatus: "CANCELLED" | "EXPIRED",
    nextPaymentStatus: "REJECTED" | "CANCELLED",
    cancelledAt: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: orderId, status: "PENDING_PAYMENT" },
        data: {
          status: nextStatus,
          paymentStatus: nextPaymentStatus,
          cancelledAt,
        },
      });

      if (updated.count !== 1) {
        return false;
      }

      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: { orderBy: { variantId: "asc" } },
        },
      });

      if (!order) {
        return false;
      }

      for (const item of order.items) {
        await tx.$executeRaw`
          UPDATE product_variants
          SET reserved_quantity = GREATEST(0, reserved_quantity - ${item.quantity}),
              updated_at = NOW()
          WHERE id = ${item.variantId}
        `;
      }

      if (order.couponId) {
        await tx.$executeRaw`
          UPDATE coupons
          SET current_uses = GREATEST(0, current_uses - 1),
              updated_at = NOW()
          WHERE id = ${order.couponId}
        `;
        await tx.couponRedemption.deleteMany({ where: { orderId } });
      }

      return true;
    });
  }

  public async markOrderRefundedOrChargeback(
    orderId: string,
    nextStatus: "REFUNDED",
    nextPaymentStatus: "REFUNDED" | "CHARGEBACK",
  ): Promise<void> {
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
      },
    });
  }

  public async findExpiredPendingOrderIds(now: Date, limit = 50): Promise<string[]> {
    const expired = await this.prisma.order.findMany({
      where: {
        status: "PENDING_PAYMENT",
        paymentExpiresAt: { lte: now },
      },
      select: { id: true },
      take: limit,
    });

    return expired.map((row) => row.id);
  }

  private toRecord(order: {
    id: string;
    orderNumber: string;
    userId: string;
    status: OrderRecord["status"];
    paymentStatus: OrderRecord["paymentStatus"];
    paymentMethod: OrderRecord["paymentMethod"];
    paymentProvider: string;
    externalPaymentId: string | null;
    idempotencyKey: string;
    subtotalCents: number;
    discountCents: number;
    shippingCents: number;
    totalCents: number;
    couponId: string | null;
    couponCodeSnapshot: string | null;
    shippingCarrier: string;
    shippingService: string;
    shippingEstimatedDays: number;
    trackingCode: string | null;
    paymentExpiresAt: Date | null;
    paidAt: Date | null;
    createdAt: Date;
  }): OrderRecord {
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      userId: order.userId,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      paymentProvider: order.paymentProvider,
      externalPaymentId: order.externalPaymentId,
      idempotencyKey: order.idempotencyKey,
      subtotalCents: order.subtotalCents,
      discountCents: order.discountCents,
      shippingCents: order.shippingCents,
      totalCents: order.totalCents,
      couponId: order.couponId,
      couponCodeSnapshot: order.couponCodeSnapshot,
      shippingCarrier: order.shippingCarrier,
      shippingService: order.shippingService,
      shippingEstimatedDays: order.shippingEstimatedDays,
      trackingCode: order.trackingCode,
      paymentExpiresAt: order.paymentExpiresAt,
      paidAt: order.paidAt,
      createdAt: order.createdAt,
    };
  }
}

export class PrismaWebhookEventRepository implements IWebhookEventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async tryBeginProcessing(input: {
    provider: string;
    externalEventId: string;
    eventType: string;
    payloadHash: string;
  }): Promise<"STARTED" | "ALREADY_PROCESSED"> {
    const existing = await this.prisma.webhookEvent.findUnique({
      where: { externalEventId: input.externalEventId },
      select: { status: true },
    });

    if (existing && (existing.status === "PROCESSED" || existing.status === "PROCESSING")) {
      return "ALREADY_PROCESSED";
    }

    if (existing) {
      await this.prisma.webhookEvent.update({
        where: { externalEventId: input.externalEventId },
        data: { status: "PROCESSING", errorMessage: null },
      });
      return "STARTED";
    }

    try {
      await this.prisma.webhookEvent.create({
        data: {
          provider: input.provider,
          externalEventId: input.externalEventId,
          eventType: input.eventType,
          payloadHash: input.payloadHash,
          status: "PROCESSING",
        },
      });
      return "STARTED";
    } catch {
      return "ALREADY_PROCESSED";
    }
  }

  public async markProcessed(externalEventId: string, processedAt: Date): Promise<void> {
    await this.prisma.webhookEvent.update({
      where: { externalEventId },
      data: { status: "PROCESSED", processedAt, errorMessage: null },
    });
  }

  public async markFailed(externalEventId: string, errorMessage: string): Promise<void> {
    await this.prisma.webhookEvent.update({
      where: { externalEventId },
      data: { status: "FAILED", errorMessage: errorMessage.slice(0, 1000) },
    });
  }
}
