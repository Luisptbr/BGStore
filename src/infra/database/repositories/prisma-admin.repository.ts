import type { PrismaClient } from "@prisma/client";
import type {
  AdminBannerInput,
  AdminBannerItem,
  AdminCouponListItem,
  AdminCreateCouponInput,
  AdminCreateProductInput,
  AdminDashboardMetrics,
  AdminOrderListItem,
  AdminProductListItem,
  AdminUpdateProductInput,
  IAdminRepository,
} from "@core/application/ports/admin.ports";
import type { OrderStatusValue } from "@core/application/ports/checkout.ports";

/**
 * Repositório Prisma do Painel Administrativo da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */
export class PrismaAdminRepository implements IAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async getDashboardMetrics(): Promise<AdminDashboardMetrics> {
    const [paidAgg, pendingCount, activeProductsCount, lowStockCount, activeCouponsCount] =
      await Promise.all([
        this.prisma.order.aggregate({
          where: {
            status: { in: ["PAID", "PREPARING", "SHIPPED", "DELIVERED"] },
          },
          _sum: { totalCents: true },
          _count: { id: true },
        }),
        this.prisma.order.count({ where: { status: "PENDING_PAYMENT" } }),
        this.prisma.product.count({ where: { status: "ACTIVE", deletedAt: null } }),
        this.prisma.productVariant.count({
          where: {
            isActive: true,
            stockQuantity: { lte: 5 },
            product: { status: "ACTIVE", deletedAt: null },
          },
        }),
        this.prisma.coupon.count({ where: { isActive: true } }),
      ]);

    return {
      paidRevenueCents: paidAgg._sum.totalCents ?? 0,
      paidOrdersCount: paidAgg._count.id,
      pendingOrdersCount: pendingCount,
      activeProductsCount,
      lowStockVariantsCount: lowStockCount,
      activeCouponsCount,
    };
  }

  public async listProducts(): Promise<AdminProductListItem[]> {
    const products = await this.prisma.product.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: {
        collection: { select: { name: true } },
        images: {
          orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }],
          select: {
            id: true,
            publicId: true,
            url: true,
            altText: true,
            variantColor: true,
            isPrimary: true,
            displayOrder: true,
          },
        },
        variants: {
          orderBy: [{ size: "asc" }, { colorName: "asc" }],
          select: {
            id: true,
            sku: true,
            size: true,
            colorName: true,
            colorHex: true,
            stockQuantity: true,
            reservedQuantity: true,
            priceCents: true,
          },
        },
      },
    });

    return products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      artistName: p.artistName,
      fabricComposition: p.fabricComposition,
      collectionId: p.collectionId,
      weightGrams: p.weightGrams,
      widthCm: p.widthCm,
      heightCm: p.heightCm,
      lengthCm: p.lengthCm,
      status: p.status,
      basePriceCents: p.basePriceCents,
      compareAtPriceCents: p.compareAtPriceCents,
      isDrop: p.isDrop,
      isFeatured: p.isFeatured,
      collectionName: p.collection?.name ?? null,
      primaryImageUrl: p.images[0]?.url ?? null,
      images: p.images,
      variants: p.variants,
      createdAt: p.createdAt,
    }));
  }

  public async createProduct(
    input: AdminCreateProductInput & { slug: string },
  ): Promise<{ id: string; slug: string }> {
    const created = await this.prisma.product.create({
      data: {
        name: input.name,
        slug: input.slug,
        shortDescription: input.shortDescription ?? null,
        description: input.description,
        artistName: input.artistName ?? null,
        fabricComposition: input.fabricComposition ?? null,
        collectionId: input.collectionId ?? null,
        basePriceCents: input.basePriceCents,
        compareAtPriceCents: input.compareAtPriceCents ?? null,
        weightGrams: input.weightGrams ?? 350,
        widthCm: input.widthCm ?? 25,
        heightCm: input.heightCm ?? 5,
        lengthCm: input.lengthCm ?? 30,
        status: input.status ?? "DRAFT",
        isDrop: Boolean(input.isDrop),
        isFeatured: Boolean(input.isFeatured),
        variants: {
          create: input.variants.map((v) => ({
            sku: v.sku.trim().toUpperCase(),
            size: v.size,
            colorName: v.colorName,
            colorHex: v.colorHex,
            priceCents: v.priceCents ?? null,
            stockQuantity: v.stockQuantity,
          })),
        },
        images: {
          create: input.images.map((img, index) => ({
            publicId: img.publicId,
            url: img.url,
            altText: img.altText,
            variantColor: img.variantColor ?? null,
            isPrimary: img.isPrimary ?? index === 0,
            displayOrder: img.displayOrder ?? index,
          })),
        },
      },
      select: { id: true, slug: true },
    });

    return created;
  }

  public async updateProduct(productId: string, input: AdminUpdateProductInput): Promise<boolean> {
    const exists = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true },
    });

    if (!exists) {
      return false;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.shortDescription !== undefined
            ? { shortDescription: input.shortDescription }
            : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.artistName !== undefined ? { artistName: input.artistName } : {}),
          ...(input.fabricComposition !== undefined
            ? { fabricComposition: input.fabricComposition }
            : {}),
          ...(input.collectionId !== undefined ? { collectionId: input.collectionId } : {}),
          ...(input.basePriceCents !== undefined ? { basePriceCents: input.basePriceCents } : {}),
          ...(input.compareAtPriceCents !== undefined
            ? { compareAtPriceCents: input.compareAtPriceCents }
            : {}),
          ...(input.weightGrams !== undefined ? { weightGrams: input.weightGrams } : {}),
          ...(input.widthCm !== undefined ? { widthCm: input.widthCm } : {}),
          ...(input.heightCm !== undefined ? { heightCm: input.heightCm } : {}),
          ...(input.lengthCm !== undefined ? { lengthCm: input.lengthCm } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.isDrop !== undefined ? { isDrop: input.isDrop } : {}),
          ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
        },
      });

      if (input.variantStockUpdates) {
        for (const variantUpdate of input.variantStockUpdates) {
          await tx.productVariant.updateMany({
            where: { id: variantUpdate.variantId, productId },
            data: {
              stockQuantity: variantUpdate.stockQuantity,
              ...(variantUpdate.priceCents !== undefined
                ? { priceCents: variantUpdate.priceCents }
                : {}),
            },
          });
        }
      }

      if (input.newVariants && input.newVariants.length > 0) {
        for (const variant of input.newVariants) {
          await tx.productVariant.create({
            data: {
              productId,
              sku: variant.sku.trim().toUpperCase(),
              size: variant.size,
              colorName: variant.colorName,
              colorHex: variant.colorHex,
              priceCents: variant.priceCents ?? null,
              stockQuantity: variant.stockQuantity,
            },
          });
        }
      }

      if (input.images !== undefined) {
        await tx.productImage.deleteMany({ where: { productId } });
        if (input.images.length > 0) {
          await tx.productImage.createMany({
            data: input.images.map((img, index) => ({
              productId,
              publicId: img.publicId,
              url: img.url,
              altText: img.altText,
              variantColor: img.variantColor ?? null,
              isPrimary: img.isPrimary ?? index === 0,
              displayOrder: img.displayOrder ?? index,
            })),
          });
        }
      }
    });

    return true;
  }

  public async softDeleteProduct(productId: string, deletedAt: Date): Promise<boolean> {
    const updated = await this.prisma.product.updateMany({
      where: { id: productId, deletedAt: null },
      data: { status: "ARCHIVED", deletedAt },
    });
    return updated.count > 0;
  }

  public async listCoupons(): Promise<AdminCouponListItem[]> {
    return this.prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
    });
  }

  public async createCoupon(input: AdminCreateCouponInput): Promise<AdminCouponListItem> {
    return this.prisma.coupon.create({
      data: {
        code: input.code,
        description: input.description ?? null,
        discountType: input.discountType,
        discountValue: input.discountValue,
        minOrderCents: input.minOrderCents ?? 0,
        maxDiscountCents: input.maxDiscountCents ?? null,
        maxUses: input.maxUses ?? null,
        maxUsesPerUser: input.maxUsesPerUser ?? 1,
        startsAt: input.startsAt ?? null,
        expiresAt: input.expiresAt ?? null,
        isActive: input.isActive ?? true,
      },
    });
  }

  public async setCouponActive(couponId: string, isActive: boolean): Promise<boolean> {
    const updated = await this.prisma.coupon.updateMany({
      where: { id: couponId },
      data: { isActive },
    });
    return updated.count > 0;
  }

  public async listOrders(statusFilter?: OrderStatusValue): Promise<AdminOrderListItem[]> {
    const orders = await this.prisma.order.findMany({
      where: statusFilter ? { status: statusFilter } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true, email: true } },
        _count: { select: { items: true } },
      },
    });

    return orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: order.user.name,
      customerEmail: order.user.email,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      totalCents: order.totalCents,
      shippingCarrier: order.shippingCarrier,
      shippingService: order.shippingService,
      trackingCode: order.trackingCode,
      createdAt: order.createdAt,
      paidAt: order.paidAt,
      itemsCount: order._count.items,
    }));
  }

  public async findOrderStatus(orderId: string): Promise<OrderStatusValue | null> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { status: true },
    });
    return order?.status ?? null;
  }

  public async updateOrderFulfillment(input: {
    orderId: string;
    status: "PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
    trackingCode?: string | null;
    now: Date;
  }): Promise<boolean> {
    const updated = await this.prisma.order.updateMany({
      where: { id: input.orderId },
      data: {
        status: input.status,
        ...(input.trackingCode !== undefined ? { trackingCode: input.trackingCode } : {}),
        ...(input.status === "SHIPPED" ? { shippedAt: input.now } : {}),
        ...(input.status === "DELIVERED" ? { deliveredAt: input.now } : {}),
        ...(input.status === "CANCELLED" ? { cancelledAt: input.now } : {}),
      },
    });
    return updated.count > 0;
  }

  public async listBanners(): Promise<AdminBannerItem[]> {
    return this.prisma.storefrontBanner.findMany({
      orderBy: [{ slot: "asc" }, { displayOrder: "asc" }, { createdAt: "desc" }],
    });
  }

  public async createBanner(input: AdminBannerInput): Promise<AdminBannerItem> {
    return this.prisma.storefrontBanner.create({
      data: {
        slot: input.slot,
        title: input.title,
        subtitle: input.subtitle ?? null,
        ctaLabel: input.ctaLabel ?? null,
        ctaUrl: input.ctaUrl ?? null,
        imageUrl: input.imageUrl,
        imagePublicId: input.imagePublicId,
        mobileImageUrl: input.mobileImageUrl ?? null,
        isActive: input.isActive ?? true,
        displayOrder: input.displayOrder ?? 0,
      },
    });
  }

  public async setBannerActive(bannerId: string, isActive: boolean): Promise<boolean> {
    const updated = await this.prisma.storefrontBanner.updateMany({
      where: { id: bannerId },
      data: { isActive },
    });
    return updated.count > 0;
  }

  public async deleteBanner(bannerId: string): Promise<boolean> {
    const deleted = await this.prisma.storefrontBanner.deleteMany({
      where: { id: bannerId },
    });
    return deleted.count > 0;
  }
}
