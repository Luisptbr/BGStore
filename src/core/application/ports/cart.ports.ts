import type { ClothingSizeValue } from "@core/application/ports/catalog.ports";

/**
 * Contratos de domínio/aplicação para Carrinho, Cupons e Cálculo de Frete.
 * Desenvolvedor: Luis "BG"
 */

export interface CartVariantSnapshot {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  productIsActive: boolean;
  variantIsActive: boolean;
  sku: string;
  size: ClothingSizeValue;
  colorName: string;
  unitPriceCents: number;
  stockQuantity: number;
  reservedQuantity: number;
  imageUrl: string | null;
  weightGrams: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
}

export interface CartItemView {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  sku: string;
  size: ClothingSizeValue;
  colorName: string;
  imageUrl: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  availableStock: number;
  weightGrams: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
}

export interface CartView {
  id: string | null;
  items: CartItemView[];
  subtotalCents: number;
  totalItems: number;
}

export interface ICartRepository {
  findByUserId(userId: string): Promise<CartView | null>;
  findByGuestTokenHash(guestTokenHash: string): Promise<CartView | null>;
  getOrCreateForUser(userId: string): Promise<string>;
  getOrCreateForGuest(guestTokenHash: string, expiresAt: Date): Promise<string>;
  findVariantSnapshot(variantId: string): Promise<CartVariantSnapshot | null>;
  upsertItem(cartId: string, variantId: string, quantity: number): Promise<void>;
  removeItem(cartId: string, variantId: string): Promise<void>;
  clearCart(cartId: string): Promise<void>;
  mergeGuestCartIntoUserCart(guestTokenHash: string, userId: string): Promise<void>;
}

export type CouponDiscountType = "PERCENTAGE" | "FIXED_CENTS";

export interface CouponRecord {
  id: string;
  code: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderCents: number;
  maxDiscountCents: number | null;
  maxUses: number | null;
  maxUsesPerUser: number;
  currentUses: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
}

export interface ICouponRepository {
  findByCode(normalizedCode: string): Promise<CouponRecord | null>;
  countUserRedemptions(couponId: string, userId: string): Promise<number>;
}

export interface ShippingPackageItem {
  weightGrams: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
  quantity: number;
  insuranceValueCents: number;
}

export interface ShippingQuoteOption {
  serviceId: string;
  carrier: string;
  serviceName: string;
  priceCents: number;
  estimatedDays: number;
}

export interface IShippingProvider {
  quoteShipping(input: {
    originZip: string;
    destinationZip: string;
    items: ShippingPackageItem[];
  }): Promise<ShippingQuoteOption[]>;
}
