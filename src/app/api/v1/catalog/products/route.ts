import { NextResponse, type NextRequest } from "next/server";
import {
  CLOTHING_SIZES,
  type CatalogSortOption,
  type ClothingSizeValue,
} from "@core/application/ports/catalog.ports";
import { createCatalogUseCases } from "@infra/factories/catalog.factory";
import { handleApiError } from "@infra/security/request-meta";

export const dynamic = "force-dynamic";

const VALID_SORTS = new Set<CatalogSortOption>([
  "featured",
  "newest",
  "price_asc",
  "price_desc",
]);

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const rawSize = params.get("tamanho")?.toUpperCase();
    const rawSort = params.get("ordem") as CatalogSortOption | null;

    const minPrice = params.get("min");
    const maxPrice = params.get("max");
    const page = params.get("pagina");

    const catalog = createCatalogUseCases();
    const result = await catalog.listProducts.execute({
      collectionSlug: params.get("colecao") ?? undefined,
      size:
        rawSize && CLOTHING_SIZES.includes(rawSize as ClothingSizeValue)
          ? (rawSize as ClothingSizeValue)
          : undefined,
      minPriceCents: minPrice ? Math.round(Number(minPrice) * 100) : undefined,
      maxPriceCents: maxPrice ? Math.round(Number(maxPrice) * 100) : undefined,
      search: params.get("busca") ?? undefined,
      onlyDrops: params.get("drops") === "true",
      sort: rawSort && VALID_SORTS.has(rawSort) ? rawSort : "featured",
      page: page ? Number.parseInt(page, 10) : 1,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
