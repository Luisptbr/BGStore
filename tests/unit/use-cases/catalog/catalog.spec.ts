import { describe, expect, it, vi } from "vitest";
import type {
  ICatalogRepository,
  ProductDetail,
} from "@core/application/ports/catalog.ports";
import {
  computeAvailableStock,
  DEFAULT_STREETWEAR_SIZE_GUIDE,
  GetProductDetailUseCase,
  ListCatalogProductsUseCase,
} from "@core/application/use-cases/catalog/catalog.use-cases";
import { DomainError } from "@core/domain/errors/domain-error";

describe("Catálogo Streetwear — Regras de Domínio e Filtros", () => {
  it("deve calcular estoque disponível descontando reservas sem nunca ficar negativo", () => {
    expect(computeAvailableStock(10, 3)).toBe(7);
    expect(computeAvailableStock(5, 5)).toBe(0);
    expect(computeAvailableStock(2, 6)).toBe(0);
  });

  it("deve validar faixa de preço e limitar pageSize máximo em 48 (anti-DoS)", async () => {
    const listMock = vi.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 48,
      totalPages: 1,
    });

    const repo: ICatalogRepository = {
      listActiveProducts: listMock,
      findActiveProductBySlug: vi.fn(),
      listActiveCollections: vi.fn(),
    };

    const useCase = new ListCatalogProductsUseCase(repo);

    await expect(
      useCase.execute({ minPriceCents: 30000, maxPriceCents: 15000 }),
    ).rejects.toThrow(DomainError);

    await useCase.execute({
      collectionSlug: "  ANIME ",
      search: "  Dragão  ",
      pageSize: 500,
    });

    expect(listMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collectionSlug: "anime",
        search: "Dragão",
        pageSize: 48,
      }),
    );
  });

  it("deve priorizar imagem primária, preencher guia de medidas padrão e calcular estoque real", async () => {
    const rawProduct: ProductDetail = {
      id: "prod-1",
      name: "Camiseta Oversized Neo Tokyo",
      slug: "camiseta-oversized-neo-tokyo",
      shortDescription: "Drop 01",
      description: "Algodão pesado 240g/m²",
      artistName: 'Luis "BG"',
      fabricComposition: "100% Algodão",
      weightGrams: 380,
      collectionName: "Anime",
      collectionSlug: "anime",
      basePriceCents: 19990,
      compareAtPriceCents: 24990,
      isDrop: true,
      isFeatured: true,
      primaryImageUrl: null,
      primaryImageAlt: null,
      availableSizes: ["G"],
      totalAvailableStock: 4,
      sizeGuide: [],
      images: [
        {
          id: "img-2",
          url: "https://res.cloudinary.com/demo/image/upload/v1/costas.jpg",
          altText: "Costas",
          blurDataUrl: null,
          variantColor: "Preto",
          isPrimary: false,
          displayOrder: 2,
        },
        {
          id: "img-1",
          url: "https://res.cloudinary.com/demo/image/upload/v1/frente.jpg",
          altText: "Frente",
          blurDataUrl: null,
          variantColor: "Preto",
          isPrimary: true,
          displayOrder: 5,
        },
      ],
      variants: [
        {
          id: "var-1",
          sku: "CHB-NT-G-BLK",
          size: "G",
          colorName: "Preto",
          colorHex: "#111111",
          effectivePriceCents: 19990,
          stockQuantity: 10,
          reservedQuantity: 6,
          availableStock: 999, // deve ser recalculado pelo Use Case
          isActive: true,
        },
      ],
    };

    const repo: ICatalogRepository = {
      listActiveProducts: vi.fn(),
      findActiveProductBySlug: vi.fn().mockResolvedValue(rawProduct),
      listActiveCollections: vi.fn(),
    };

    const detailUseCase = new GetProductDetailUseCase(repo);
    const detail = await detailUseCase.execute("CAMISETA-OVERSIZED-NEO-TOKYO");

    expect(detail.images[0]?.id).toBe("img-1");
    expect(detail.variants[0]?.availableStock).toBe(4);
    expect(detail.sizeGuide).toEqual(DEFAULT_STREETWEAR_SIZE_GUIDE);
  });
});
