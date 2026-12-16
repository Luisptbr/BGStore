/**
 * Contratos de domínio/aplicação para Vitrine Pública e Catálogo Streetwear.
 * Desenvolvedor: Luis "BG"
 */

export const CLOTHING_SIZES = ["PP", "P", "M", "G", "GG", "EGG", "OVERSIZED"] as const;
export type ClothingSizeValue = (typeof CLOTHING_SIZES)[number];

export type CatalogSortOption = "newest" | "price_asc" | "price_desc" | "featured";

export interface SizeGuideRow {
  size: ClothingSizeValue;
  widthCm: number;
  lengthCm: number;
  sleeveCm: number;
}

export interface ProductImageDetail {
  id: string;
  url: string;
  altText: string;
  blurDataUrl: string | null;
  variantColor: string | null;
  isPrimary: boolean;
  displayOrder: number;
}

export interface ProductVariantDetail {
  id: string;
  sku: string;
  size: ClothingSizeValue;
  colorName: string;
  colorHex: string;
  effectivePriceCents: number;
  stockQuantity: number;
  reservedQuantity: number;
  availableStock: number;
  isActive: boolean;
}

export interface CatalogProductSummary {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  artistName: string | null;
  collectionName: string | null;
  collectionSlug: string | null;
  basePriceCents: number;
  compareAtPriceCents: number | null;
  isDrop: boolean;
  isFeatured: boolean;
  primaryImageUrl: string | null;
  primaryImageAlt: string | null;
  availableSizes: ClothingSizeValue[];
  totalAvailableStock: number;
}

export interface ProductDetail extends CatalogProductSummary {
  description: string;
  fabricComposition: string | null;
  weightGrams: number;
  sizeGuide: SizeGuideRow[];
  images: ProductImageDetail[];
  variants: ProductVariantDetail[];
}

export interface CollectionSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  bannerImageUrl: string | null;
  isFeatured: boolean;
}

export interface BannerItem {
  id: string;
  slot: "HERO_PRIMARY" | "SECONDARY_DROP" | "ANNOUNCEMENT_BAR";
  title: string;
  subtitle: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
}

export interface CatalogFilterQuery {
  collectionSlug?: string;
  size?: ClothingSizeValue;
  minPriceCents?: number;
  maxPriceCents?: number;
  search?: string;
  onlyDrops?: boolean;
  sort?: CatalogSortOption;
  page?: number;
  pageSize?: number;
}

export interface PaginatedCatalogResult {
  items: CatalogProductSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ICatalogRepository {
  listActiveProducts(query: Required<Pick<CatalogFilterQuery, "page" | "pageSize" | "sort">> & Omit<CatalogFilterQuery, "page" | "pageSize" | "sort">): Promise<PaginatedCatalogResult>;
  findActiveProductBySlug(slug: string): Promise<ProductDetail | null>;
  listActiveCollections(): Promise<CollectionSummary[]>;
}

export interface IStorefrontRepository {
  listActiveBanners(now: Date): Promise<BannerItem[]>;
}
