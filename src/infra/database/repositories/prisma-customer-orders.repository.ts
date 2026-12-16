import type { PrismaClient } from "@prisma/client";
import type {
  CustomerOrderView,
  ICustomerOrderReadRepository,
} from "@core/application/use-cases/orders/customer-orders.use-cases";

export class PrismaCustomerOrderReadRepository implements ICustomerOrderReadRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async listByUserId(userId: string): Promise<CustomerOrderView[]> {
    const orders = await this.prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        items: {
          orderBy: { id: "asc" },
        },
      },
    });

    return orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      subtotalCents: order.subtotalCents,
      discountCents: order.discountCents,
      shippingCents: order.shippingCents,
      totalCents: order.totalCents,
      couponCode: order.couponCodeSnapshot,
      shippingCarrier: order.shippingCarrier,
      shippingService: order.shippingService,
      shippingEstimatedDays: order.shippingEstimatedDays,
      trackingCode: order.trackingCode,
      paidAt: order.paidAt,
      shippedAt: order.shippedAt,
      deliveredAt: order.deliveredAt,
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        id: item.id,
        productName: item.productNameSnapshot,
        sku: item.variantSkuSnapshot,
        size: item.sizeSnapshot,
        color: item.colorSnapshot,
        imageUrl: item.imageUrlSnapshot,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        totalPriceCents: item.totalPriceCents,
      })),
    }));
  }
}
