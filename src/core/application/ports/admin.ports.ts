import type { ClothingSizeValue } from "@core/application/ports/catalog.ports";
import type { CouponDiscountType } from "@core/application/ports/cart.ports";
import type { OrderStatusValue, PaymentStatusValue } from "@core/application/ports/checkout.ports";
import type { AuthRole } from "@core/application/ports/security.ports";

/**
 * Contratos de domínio/aplicação do Painel Administrativo da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */

export interface AdminActor {
  userId: string;
  role: AuthRole;
  emailVerified: boolean;
  ipAddress?: string;
}

export interface AdminDashboardMetrics {
  paidRevenueCents: number;
  paidOrdersCount: number;
  pendingOrdersCount: number;
  activeProductsCount: number;
  lowStockVariantsCount: number;
  activeCouponsCount: number;
}

export interface AdminVariantInput {
  sku: string;
  size: ClothingSizeValue;
  colorName: string;
  colorHex: string;
  priceCents?: number | null;
  stockQuantity: number;
}

export interface AdminImageInput {
  publicId: string;
  url: string;
  altText: string;
  variantColor?: string | null;
  isPrimary?: boolean;
  displayOrder?: number;
}

export const MAX_IMAGES_PER_COLOR = 5;

export interface AdminCreateProductInput {
  name: string;
  slug?: string;
  shortDescription?: string;
  description: string;
  artistName?: string;
  fabricComposition?: string;
  collectionId?: string | null;
  basePriceCents: number;
  compareAtPriceCents?: number | null;
  weightGrams?: number;
  widthCm?: number;
  heightCm?: number;
  lengthCm?: number;
  status?: "DRAFT" | "ACTIVE" | "PAUSED";
  isDrop?: boolean;
  isFeatured?: boolean;
  variants: AdminVariantInput[];
  images: AdminImageInput[];
}

export interface AdminUpdateProductInput {
  name?: string;
  shortDescription?: string | null;
  description?: string;
  artistName?: string | null;
  fabricComposition?: string | null;
  collectionId?: string | null;
  basePriceCents?: number;
  compareAtPriceCents?: number | null;
  weightGrams?: number;
  widthCm?: number;
  heightCm?: number;
  lengthCm?: number;
  status?: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  isDrop?: boolean;
  isFeatured?: boolean;
  variantStockUpdates?: Array<{
    variantId: string;
    stockQuantity: number;
    priceCents?: number | null;
  }>;
  newVariants?: AdminVariantInput[];
  images?: AdminImageInput[];
}

export interface AdminProductListItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  artistName: string | null;
  fabricComposition: string | null;
  collectionId: string | null;
  weightGrams: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  basePriceCents: number;
  compareAtPriceCents: number | null;
  isDrop: boolean;
  isFeatured: boolean;
  collectionName: string | null;
  primaryImageUrl: string | null;
  images: Array<{
    id: string;
    publicId: string;
    url: string;
    altText: string;
    variantColor: string | null;
    isPrimary: boolean;
    displayOrder: number;
  }>;
  variants: Array<{
    id: string;
    sku: string;
    size: ClothingSizeValue;
    colorName: string;
    colorHex: string;
    stockQuantity: number;
    reservedQuantity: number;
    priceCents: number | null;
  }>;
  createdAt: Date;
}

export interface AdminCreateCouponInput {
  code: string;
  description?: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderCents?: number;
  maxDiscountCents?: number | null;
  maxUses?: number | null;
  maxUsesPerUser?: number;
  startsAt?: Date | null;
  expiresAt?: Date | null;
  isActive?: boolean;
}

export interface AdminCouponListItem {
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
  createdAt: Date;
}

export interface AdminOrderListItem {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  status: OrderStatusValue;
  paymentStatus: PaymentStatusValue;
  paymentMethod: string;
  totalCents: number;
  shippingCarrier: string;
  shippingService: string;
  trackingCode: string | null;
  createdAt: Date;
  paidAt: Date | null;
  itemsCount: number;
}

export interface AdminBannerInput {
  slot: "HERO_PRIMARY" | "SECONDARY_DROP" | "ANNOUNCEMENT_BAR";
  title: string;
  subtitle?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  imageUrl: string;
  imagePublicId: string;
  mobileImageUrl?: string | null;
  isActive?: boolean;
  displayOrder?: number;
}

export interface AdminBannerItem {
  id: string;
  slot: "HERO_PRIMARY" | "SECONDARY_DROP" | "ANNOUNCEMENT_BAR";
  title: string;
  subtitle: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  imageUrl: string;
  imagePublicId: string;
  isActive: boolean;
  displayOrder: number;
  createdAt: Date;
}

export interface IAdminRepository {
  getDashboardMetrics(): Promise<AdminDashboardMetrics>;

  listProducts(): Promise<AdminProductListItem[]>;
  createProduct(input: AdminCreateProductInput & { slug: string }): Promise<{ id: string; slug: string }>;
  updateProduct(productId: string, input: AdminUpdateProductInput): Promise<boolean>;
  softDeleteProduct(productId: string, deletedAt: Date): Promise<boolean>;

  listCoupons(): Promise<AdminCouponListItem[]>;
  createCoupon(input: AdminCreateCouponInput): Promise<AdminCouponListItem>;
  setCouponActive(couponId: string, isActive: boolean): Promise<boolean>;

  listOrders(statusFilter?: OrderStatusValue): Promise<AdminOrderListItem[]>;
  findOrderStatus(orderId: string): Promise<OrderStatusValue | null>;
  updateOrderFulfillment(input: {
    orderId: string;
    status: "PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
    trackingCode?: string | null;
    now: Date;
  }): Promise<boolean>;

  listBanners(): Promise<AdminBannerItem[]>;
  createBanner(input: AdminBannerInput): Promise<AdminBannerItem>;
  setBannerActive(bannerId: string, isActive: boolean): Promise<boolean>;
  deleteBanner(bannerId: string): Promise<boolean>;
}
