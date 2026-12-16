import { Filter } from "lucide-react";
import Link from "next/link";
import {
  CLOTHING_SIZES,
  type CatalogSortOption,
  type ClothingSizeValue,
  type CollectionSummary,
  type PaginatedCatalogResult,
} from "@core/application/ports/catalog.ports";
import { createCatalogUseCases } from "@infra/factories/catalog.factory";
import { ProductCard } from "@presentation/components/store/product-card";
import { Button } from "@presentation/components/ui/button";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";

export const dynamic = "force-dynamic";

interface CatalogPageProps {
  searchParams: Promise<{
    colecao?: string;
    tamanho?: string;
    min?: string;
    max?: string;
    busca?: string;
    drops?: string;
    ordem?: string;
    pagina?: string;
  }>;
}

const VALID_SORTS = new Set<CatalogSortOption>([
  "featured",
  "newest",
  "price_asc",
  "price_desc",
]);

export default async function CatalogoPage({ searchParams }: CatalogPageProps) {
  const params = await searchParams;
  const rawSize = params.tamanho?.toUpperCase();
  const size =
    rawSize && CLOTHING_SIZES.includes(rawSize as ClothingSizeValue)
      ? (rawSize as ClothingSizeValue)
      : undefined;
  const sort =
    params.ordem && VALID_SORTS.has(params.ordem as CatalogSortOption)
      ? (params.ordem as CatalogSortOption)
      : "featured";

  const minPriceCents =
    params.min && !Number.isNaN(Number(params.min))
      ? Math.max(0, Math.round(Number(params.min) * 100))
      : undefined;
  const maxPriceCents =
    params.max && !Number.isNaN(Number(params.max))
      ? Math.max(0, Math.round(Number(params.max) * 100))
      : undefined;
  const page = params.pagina ? Math.max(1, Number.parseInt(params.pagina, 10) || 1) : 1;

  let collections: CollectionSummary[] = [];
  let catalogResult: PaginatedCatalogResult = {
    items: [],
    total: 0,
    page: 1,
    pageSize: 12,
    totalPages: 1,
  };

  try {
    const catalog = createCatalogUseCases();
    [collections, catalogResult] = await Promise.all([
      catalog.catalogRepo.listActiveCollections(),
      catalog.listProducts.execute({
        collectionSlug: params.colecao,
        size,
        minPriceCents,
        maxPriceCents,
        search: params.busca,
        onlyDrops: params.drops === "true",
        sort,
        page,
      }),
    ]);
  } catch {
    // Fallback limpo quando o banco não está conectado no ambiente local
  }

  return (
    <main className="container py-10">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
          Chatuba Store • Streetwear
        </p>
        <h1 className="mt-1 text-3xl font-black uppercase tracking-tight sm:text-4xl">
          Catálogo Completo
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {catalogResult.total} {catalogResult.total === 1 ? "peça encontrada" : "peças encontradas"}
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        {/* Sidebar de Filtros */}
        <aside className="h-fit rounded-xl border border-border bg-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em]">
              <Filter className="h-4 w-4 text-accent" />
              Filtros
            </h2>
            <Link href="/catalogo" className="text-xs text-muted-foreground hover:text-accent">
              Limpar
            </Link>
          </div>

          <form method="GET" action="/catalogo" className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="busca">Buscar peça ou artista</Label>
              <Input
                id="busca"
                name="busca"
                defaultValue={params.busca ?? ""}
                placeholder="Ex: Cyberpunk, Oversized..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="colecao">Coleção</Label>
              <select
                id="colecao"
                name="colecao"
                defaultValue={params.colecao ?? ""}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="">Todas as coleções</option>
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.slug}>
                    {collection.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tamanho">Tamanho</Label>
              <select
                id="tamanho"
                name="tamanho"
                defaultValue={size ?? ""}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="">Todos os tamanhos</option>
                {CLOTHING_SIZES.map((clothingSize) => (
                  <option key={clothingSize} value={clothingSize}>
                    {clothingSize}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="min">Min (R$)</Label>
                <Input
                  id="min"
                  name="min"
                  type="number"
                  min={0}
                  step="1"
                  defaultValue={params.min ?? ""}
                  placeholder="0"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="max">Máx (R$)</Label>
                <Input
                  id="max"
                  name="max"
                  type="number"
                  min={0}
                  step="1"
                  defaultValue={params.max ?? ""}
                  placeholder="500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ordem">Ordenar por</Label>
              <select
                id="ordem"
                name="ordem"
                defaultValue={sort}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="featured">Destaques</option>
                <option value="newest">Mais recentes</option>
                <option value="price_asc">Menor preço</option>
                <option value="price_desc">Maior preço</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
              <input
                type="checkbox"
                name="drops"
                value="true"
                defaultChecked={params.drops === "true"}
                className="h-4 w-4 accent-accent"
              />
              Mostrar somente Drops limitados
            </label>

            <Button type="submit" size="lg" className="w-full">
              Aplicar filtros
            </Button>
          </form>
        </aside>

        {/* Grade de Produtos */}
        <section>
          {catalogResult.items.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {catalogResult.items.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-12 text-center">
              <p className="text-base font-bold uppercase tracking-wider text-foreground">
                Nenhuma peça encontrada com esses filtros
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Tente remover algum filtro ou explorar todas as coleções da Chatuba Store.
              </p>
              <Link
                href="/catalogo"
                className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-accent px-5 text-xs font-bold uppercase tracking-wider text-accent-foreground"
              >
                Ver catálogo completo
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
