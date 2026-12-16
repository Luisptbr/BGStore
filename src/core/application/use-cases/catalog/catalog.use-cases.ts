import {
  CLOTHING_SIZES,
  type BannerItem,
  type CatalogFilterQuery,
  type CatalogProductSummary,
  type ClothingSizeValue,
  type CollectionSummary,
  type ICatalogRepository,
  type IStorefrontRepository,
  type PaginatedCatalogResult,
  type ProductDetail,
  type SizeGuideRow,
} from "@core/application/ports/catalog.ports";
import { DomainError } from "@core/domain/errors/domain-error";

const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 48;

export const DEFAULT_STREETWEAR_SIZE_GUIDE: SizeGuideRow[] = [
  { size: "P", widthCm: 54, lengthCm: 72, sleeveCm: 22 },
  { size: "M", widthCm: 57, lengthCm: 75, sleeveCm: 23 },
  { size: "G", widthCm: 60, lengthCm: 78, sleeveCm: 24 },
  { size: "GG", widthCm: 63, lengthCm: 81, sleeveCm: 25 },
  { size: "OVERSIZED", widthCm: 66, lengthCm: 83, sleeveCm: 27 },
];

/**
 * Calcula estoque realmente disponível descontando peças reservadas em checkouts pendentes.
 * Desenvolvedor: Luis "BG"
 */
export function computeAvailableStock(stockQuantity: number, reservedQuantity: number): number {
  return Math.max(0, stockQuantity - reservedQuantity);
}

export class ListCatalogProductsUseCase {
  constructor(private readonly catalogRepo: ICatalogRepository) {}

  public async execute(input: CatalogFilterQuery = {}): Promise<PaginatedCatalogResult> {
    const page = Math.max(1, Math.floor(input.page ?? 1));
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(input.pageSize ?? DEFAULT_PAGE_SIZE)));

    if (input.size && !CLOTHING_SIZES.includes(input.size)) {
      throw new DomainError("Tamanho filtrado é inválido.", "INVALID_SIZE_FILTER", 400);
    }

    if (
      input.minPriceCents !== undefined &&
      (!Number.isInteger(input.minPriceCents) || input.minPriceCents < 0)
    ) {
      throw new DomainError("Preço mínimo inválido.", "INVALID_PRICE_FILTER", 400);
    }

    if (
      input.maxPriceCents !== undefined &&
      (!Number.isInteger(input.maxPriceCents) || input.maxPriceCents < 0)
    ) {
      throw new DomainError("Preço máximo inválido.", "INVALID_PRICE_FILTER", 400);
    }

    if (
      input.minPriceCents !== undefined &&
      input.maxPriceCents !== undefined &&
      input.minPriceCents > input.maxPriceCents
    ) {
      throw new DomainError(
        "O preço mínimo não pode ser maior que o preço máximo.",
        "INVALID_PRICE_RANGE",
        400,
      );
    }

    const sanitizedSearch = input.search?.trim().slice(0, 80) || undefined;
    const sanitizedCollection = input.collectionSlug?.trim().toLowerCase() || undefined;

    return this.catalogRepo.listActiveProducts({
      collectionSlug: sanitizedCollection,
      size: input.size as ClothingSizeValue | undefined,
      minPriceCents: input.minPriceCents,
      maxPriceCents: input.maxPriceCents,
      search: sanitizedSearch,
      onlyDrops: Boolean(input.onlyDrops),
      sort: input.sort ?? "featured",
      page,
      pageSize,
    });
  }
}

export class GetProductDetailUseCase {
  constructor(private readonly catalogRepo: ICatalogRepository) {}

  public async execute(rawSlug: string): Promise<ProductDetail> {
    const slug = rawSlug.trim().toLowerCase();
    if (!slug) {
      throw new DomainError("Produto não encontrado.", "PRODUCT_NOT_FOUND", 404);
    }

    const product = await this.catalogRepo.findActiveProductBySlug(slug);
    if (!product) {
      throw new DomainError("Produto não encontrado ou indisponível.", "PRODUCT_NOT_FOUND", 404);
    }

    const sortedImages = [...product.images].sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) {
        return a.isPrimary ? -1 : 1;
      }
      return a.displayOrder - b.displayOrder;
    });

    const normalizedVariants = product.variants.map((variant) => ({
      ...variant,
      availableStock: computeAvailableStock(variant.stockQuantity, variant.reservedQuantity),
    }));

    return {
      ...product,
      images: sortedImages,
      variants: normalizedVariants,
      sizeGuide: product.sizeGuide.length > 0 ? product.sizeGuide : DEFAULT_STREETWEAR_SIZE_GUIDE,
    };
  }
}

export interface StorefrontHomeData {
  heroBanner: BannerItem | null;
  secondaryBanner: BannerItem | null;
  collections: CollectionSummary[];
  featuredDrops: CatalogProductSummary[];
  latestProducts: CatalogProductSummary[];
}

export class GetStorefrontHomeUseCase {
  constructor(
    private readonly catalogRepo: ICatalogRepository,
    private readonly storefrontRepo: IStorefrontRepository,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public async execute(): Promise<StorefrontHomeData> {
    const now = this.nowProvider();

    const [banners, collections, dropsResult, latestResult] = await Promise.all([
      this.storefrontRepo.listActiveBanners(now),
      this.catalogRepo.listActiveCollections(),
      this.catalogRepo.listActiveProducts({
        onlyDrops: true,
        sort: "featured",
        page: 1,
        pageSize: 4,
      }),
      this.catalogRepo.listActiveProducts({
        sort: "newest",
        page: 1,
        pageSize: 8,
      }),
    ]);

    const heroBanner = banners.find((b) => b.slot === "HERO_PRIMARY") ?? null;
    const secondaryBanner = banners.find((b) => b.slot === "SECONDARY_DROP") ?? null;

    return {
      heroBanner,
      secondaryBanner,
      collections,
      featuredDrops: dropsResult.items,
      latestProducts: latestResult.items,
    };
  }
}
