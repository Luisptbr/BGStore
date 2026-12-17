import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  BannerItem,
  CatalogFilterQuery,
  CatalogProductSummary,
  ClothingSizeValue,
  CollectionSummary,
  ICatalogRepository,
  IStorefrontRepository,
  PaginatedCatalogResult,
  ProductDetail,
  SizeGuideRow,
} from "@core/application/ports/catalog.ports";
import { computeAvailableStock } from "@core/application/use-cases/catalog/catalog.use-cases";
import { buildOptimizedCloudinaryUrl } from "@infra/storage/cloudinary.service";

/**
 * Repositório Prisma para Vitrine Pública e Catálogo Streetwear.
 * Expõe somente produtos ATIVOS (não excluídos) e estoque disponível real.
 * Desenvolvedor: Luis "BG"
 */
export class PrismaCatalogRepository implements ICatalogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async listActiveProducts(
    query: Required<Pick<CatalogFilterQuery, "page" | "pageSize" | "sort">> &
      Omit<CatalogFilterQuery, "page" | "pageSize" | "sort">,
  ): Promise<PaginatedCatalogResult> {
    const where: Prisma.ProductWhereInput = {
      status: "ACTIVE",
      deletedAt: null,
      ...(query.onlyDrops ? { isDrop: true } : {}),
      ...(query.collectionSlug
        ? { collection: { slug: query.collectionSlug, isActive: true } }
        : {}),
      ...(query.size
        ? {
            variants: {
              some: {
                size: query.size,
                isActive: true,
              },
            },
          }
        : {}),
      ...(query.minPriceCents !== undefined || query.maxPriceCents !== undefined
        ? {
            basePriceCents: {
              ...(query.minPriceCents !== undefined ? { gte: query.minPriceCents } : {}),
              ...(query.maxPriceCents !== undefined ? { lte: query.maxPriceCents } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { shortDescription: { contains: query.search, mode: "insensitive" } },
              { artistName: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      query.sort === "price_asc"
        ? [{ basePriceCents: "asc" }, { createdAt: "desc" }]
        : query.sort === "price_desc"
          ? [{ basePriceCents: "desc" }, { createdAt: "desc" }]
          : query.sort === "newest"
            ? [{ createdAt: "desc" }]
            : [{ isFeatured: "desc" }, { isDrop: "desc" }, { createdAt: "desc" }];

    const skip = (query.page - 1) * query.pageSize;

    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: query.pageSize,
        include: {
          collection: { select: { name: true, slug: true } },
          images: {
            orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }],
            take: 1,
          },
          variants: {
            where: { isActive: true },
            select: {
              size: true,
              stockQuantity: true,
              reservedQuantity: true,
            },
          },
        },
      }),
    ]);

    const items: CatalogProductSummary[] = products.map((product) => {
      const availableSizesSet = new Set<ClothingSizeValue>();
      let totalAvailableStock = 0;

      for (const variant of product.variants) {
        const available = computeAvailableStock(variant.stockQuantity, variant.reservedQuantity);
        totalAvailableStock += available;
        if (available > 0) {
          availableSizesSet.add(variant.size);
        }
      }

      const primaryImage = product.images[0];

      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        shortDescription: product.shortDescription,
        artistName: product.artistName,
        collectionName: product.collection?.name ?? null,
        collectionSlug: product.collection?.slug ?? null,
        basePriceCents: product.basePriceCents,
        compareAtPriceCents: product.compareAtPriceCents,
        isDrop: product.isDrop,
        isFeatured: product.isFeatured,
        primaryImageUrl: primaryImage
          ? buildOptimizedCloudinaryUrl(primaryImage.url, {
              width: 800,
              height: 1000,
              padToStandardRatio: true,
            })
          : null,
        primaryImageAlt: primaryImage?.altText ?? product.name,
        availableSizes: Array.from(availableSizesSet),
        totalAvailableStock,
      };
    });

    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  public async findActiveProductBySlug(slug: string): Promise<ProductDetail | null> {
    const product = await this.prisma.product.findFirst({
      where: {
        slug,
        status: "ACTIVE",
        deletedAt: null,
      },
      include: {
        collection: { select: { name: true, slug: true } },
        images: {
          orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }],
        },
        variants: {
          where: { isActive: true },
          orderBy: [{ size: "asc" }, { colorName: "asc" }],
        },
      },
    });

    if (!product) {
      return null;
    }

    const availableSizesSet = new Set<ClothingSizeValue>();
    let totalAvailableStock = 0;

    const variants = product.variants.map((variant) => {
      const availableStock = computeAvailableStock(variant.stockQuantity, variant.reservedQuantity);
      totalAvailableStock += availableStock;
      if (availableStock > 0) {
        availableSizesSet.add(variant.size);
      }

      return {
        id: variant.id,
        sku: variant.sku,
        size: variant.size,
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        effectivePriceCents: variant.priceCents ?? product.basePriceCents,
        stockQuantity: variant.stockQuantity,
        reservedQuantity: variant.reservedQuantity,
        availableStock,
        isActive: variant.isActive,
      };
    });

    const images = product.images.map((image) => ({
      id: image.id,
      url: buildOptimizedCloudinaryUrl(image.url, {
        width: 1200,
        height: 1500,
        padToStandardRatio: true,
        quality: "auto:best",
      }),
      altText: image.altText,
      blurDataUrl: image.blurDataUrl,
      variantColor: image.variantColor,
      isPrimary: image.isPrimary,
      displayOrder: image.displayOrder,
    }));

    const sizeGuide = Array.isArray(product.sizeGuideJson)
      ? (product.sizeGuideJson as unknown as SizeGuideRow[])
      : [];

    const primaryImage = images[0];

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      shortDescription: product.shortDescription,
      description: product.description,
      artistName: product.artistName,
      fabricComposition: product.fabricComposition,
      collectionName: product.collection?.name ?? null,
      collectionSlug: product.collection?.slug ?? null,
      basePriceCents: product.basePriceCents,
      compareAtPriceCents: product.compareAtPriceCents,
      isDrop: product.isDrop,
      isFeatured: product.isFeatured,
      primaryImageUrl: primaryImage?.url ?? null,
      primaryImageAlt: primaryImage?.altText ?? product.name,
      availableSizes: Array.from(availableSizesSet),
      totalAvailableStock,
      sizeGuide,
      images,
      variants,
    };
  }

  public async listActiveCollections(): Promise<CollectionSummary[]> {
    const collections = await this.prisma.collection.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        bannerImageUrl: true,
        isFeatured: true,
      },
    });

    return collections.map((collection) => ({
      ...collection,
      bannerImageUrl: collection.bannerImageUrl
        ? buildOptimizedCloudinaryUrl(collection.bannerImageUrl, { width: 1000 })
        : null,
    }));
  }
}

export class PrismaStorefrontRepository implements IStorefrontRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async listActiveBanners(now: Date): Promise<BannerItem[]> {
    const banners = await this.prisma.storefrontBanner.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
      orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        slot: true,
        title: true,
        subtitle: true,
        ctaLabel: true,
        ctaUrl: true,
        imageUrl: true,
        mobileImageUrl: true,
      },
    });

    return banners.map((banner) => ({
      ...banner,
      imageUrl: buildOptimizedCloudinaryUrl(banner.imageUrl, { width: 1920, quality: "auto:best" }),
      mobileImageUrl: banner.mobileImageUrl
        ? buildOptimizedCloudinaryUrl(banner.mobileImageUrl, { width: 900 })
        : null,
    }));
  }
}
