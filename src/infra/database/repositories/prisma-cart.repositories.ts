import type { PrismaClient } from "@prisma/client";
import type {
  CartItemView,
  CartVariantSnapshot,
  CartView,
  CouponRecord,
  ICartRepository,
  ICouponRepository,
} from "@core/application/ports/cart.ports";
import { MAX_QUANTITY_PER_CART_ITEM } from "@core/application/use-cases/cart/cart.use-cases";
import { computeAvailableStock } from "@core/application/use-cases/catalog/catalog.use-cases";
import { buildOptimizedCloudinaryUrl } from "@infra/storage/cloudinary.service";

/**
 * Repositórios Prisma para Carrinho Persistente (Visitante/Cliente) e Cupons.
 * Desenvolvedor: Luis "BG"
 */
export class PrismaCartRepository implements ICartRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async findByUserId(userId: string): Promise<CartView | null> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: this.cartInclude(),
    });

    return cart ? this.toCartView(cart) : null;
  }

  public async findByGuestTokenHash(guestTokenHash: string): Promise<CartView | null> {
    const cart = await this.prisma.cart.findUnique({
      where: { guestTokenHash },
      include: this.cartInclude(),
    });

    return cart ? this.toCartView(cart) : null;
  }

  public async getOrCreateForUser(userId: string): Promise<string> {
    const cart = await this.prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
      select: { id: true },
    });

    return cart.id;
  }

  public async getOrCreateForGuest(guestTokenHash: string, expiresAt: Date): Promise<string> {
    const cart = await this.prisma.cart.upsert({
      where: { guestTokenHash },
      update: { expiresAt },
      create: { guestTokenHash, expiresAt },
      select: { id: true },
    });

    return cart.id;
  }

  public async findVariantSnapshot(variantId: string): Promise<CartVariantSnapshot | null> {
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      include: {
        product: {
          include: {
            images: {
              orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }],
              take: 1,
            },
          },
        },
      },
    });

    if (!variant) {
      return null;
    }

    const primaryImage = variant.product.images[0];

    return {
      variantId: variant.id,
      productId: variant.product.id,
      productName: variant.product.name,
      productSlug: variant.product.slug,
      productIsActive: variant.product.status === "ACTIVE" && variant.product.deletedAt === null,
      variantIsActive: variant.isActive,
      sku: variant.sku,
      size: variant.size,
      colorName: variant.colorName,
      unitPriceCents: variant.priceCents ?? variant.product.basePriceCents,
      stockQuantity: variant.stockQuantity,
      reservedQuantity: variant.reservedQuantity,
      imageUrl: primaryImage ? buildOptimizedCloudinaryUrl(primaryImage.url, { width: 400 }) : null,
      weightGrams: variant.product.weightGrams,
      widthCm: variant.product.widthCm,
      heightCm: variant.product.heightCm,
      lengthCm: variant.product.lengthCm,
    };
  }

  public async upsertItem(cartId: string, variantId: string, quantity: number): Promise<void> {
    await this.prisma.cartItem.upsert({
      where: {
        cartId_variantId: { cartId, variantId },
      },
      update: { quantity },
      create: { cartId, variantId, quantity },
    });
  }

  public async removeItem(cartId: string, variantId: string): Promise<void> {
    await this.prisma.cartItem.deleteMany({
      where: { cartId, variantId },
    });
  }

  public async clearCart(cartId: string): Promise<void> {
    await this.prisma.cartItem.deleteMany({
      where: { cartId },
    });
  }

  public async mergeGuestCartIntoUserCart(guestTokenHash: string, userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const guestCart = await tx.cart.findUnique({
        where: { guestTokenHash },
        include: {
          items: {
            include: {
              variant: true,
            },
          },
        },
      });

      if (!guestCart || guestCart.items.length === 0) {
        return;
      }

      const userCart = await tx.cart.upsert({
        where: { userId },
        update: {},
        create: { userId },
        include: { items: true },
      });

      const existingMap = new Map(userCart.items.map((item) => [item.variantId, item.quantity]));

      for (const guestItem of guestCart.items) {
        const available = computeAvailableStock(
          guestItem.variant.stockQuantity,
          guestItem.variant.reservedQuantity,
        );
        if (available <= 0 || !guestItem.variant.isActive) {
          continue;
        }

        const currentQty = existingMap.get(guestItem.variantId) ?? 0;
        const mergedQty = Math.min(
          MAX_QUANTITY_PER_CART_ITEM,
          available,
          currentQty + guestItem.quantity,
        );

        await tx.cartItem.upsert({
          where: {
            cartId_variantId: {
              cartId: userCart.id,
              variantId: guestItem.variantId,
            },
          },
          update: { quantity: mergedQty },
          create: {
            cartId: userCart.id,
            variantId: guestItem.variantId,
            quantity: mergedQty,
          },
        });
      }

      await tx.cart.delete({ where: { id: guestCart.id } });
    });
  }

  private cartInclude() {
    return {
      items: {
        orderBy: { createdAt: "asc" as const },
        include: {
          variant: {
            include: {
              product: {
                include: {
                  images: {
                    orderBy: [{ isPrimary: "desc" as const }, { displayOrder: "asc" as const }],
                    take: 1,
                  },
                },
              },
            },
          },
        },
      },
    };
  }

  private toCartView(cart: {
    id: string;
    items: Array<{
      variantId: string;
      quantity: number;
      variant: {
        id: string;
        sku: string;
        size: "PP" | "P" | "M" | "G" | "GG" | "EGG" | "OVERSIZED";
        colorName: string;
        priceCents: number | null;
        stockQuantity: number;
        reservedQuantity: number;
        isActive: boolean;
        product: {
          id: string;
          name: string;
          slug: string;
          basePriceCents: number;
          status: string;
          deletedAt: Date | null;
          weightGrams: number;
          widthCm: number;
          heightCm: number;
          lengthCm: number;
          images: Array<{ url: string }>;
        };
      };
    }>;
  }): CartView {
    const items: CartItemView[] = [];
    let subtotalCents = 0;
    let totalItems = 0;

    for (const item of cart.items) {
      const product = item.variant.product;
      if (product.status !== "ACTIVE" || product.deletedAt !== null || !item.variant.isActive) {
        continue;
      }

      const unitPriceCents = item.variant.priceCents ?? product.basePriceCents;
      const lineTotalCents = unitPriceCents * item.quantity;
      const availableStock = computeAvailableStock(
        item.variant.stockQuantity,
        item.variant.reservedQuantity,
      );

      subtotalCents += lineTotalCents;
      totalItems += item.quantity;

      items.push({
        variantId: item.variant.id,
        productId: product.id,
        productName: product.name,
        productSlug: product.slug,
        sku: item.variant.sku,
        size: item.variant.size,
        colorName: item.variant.colorName,
        imageUrl: product.images[0]
          ? buildOptimizedCloudinaryUrl(product.images[0].url, { width: 320 })
          : null,
        unitPriceCents,
        quantity: item.quantity,
        lineTotalCents,
        availableStock,
        weightGrams: product.weightGrams,
        widthCm: product.widthCm,
        heightCm: product.heightCm,
        lengthCm: product.lengthCm,
      });
    }

    return {
      id: cart.id,
      items,
      subtotalCents,
      totalItems,
    };
  }
}

export class PrismaCouponRepository implements ICouponRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async findByCode(normalizedCode: string): Promise<CouponRecord | null> {
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: normalizedCode },
    });

    if (!coupon) {
      return null;
    }

    return {
      id: coupon.id,
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minOrderCents: coupon.minOrderCents,
      maxDiscountCents: coupon.maxDiscountCents,
      maxUses: coupon.maxUses,
      maxUsesPerUser: coupon.maxUsesPerUser,
      currentUses: coupon.currentUses,
      startsAt: coupon.startsAt,
      expiresAt: coupon.expiresAt,
      isActive: coupon.isActive,
    };
  }

  public async countUserRedemptions(couponId: string, userId: string): Promise<number> {
    return this.prisma.couponRedemption.count({
      where: { couponId, userId },
    });
  }
}
