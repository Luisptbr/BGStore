import { ArrowRight, Flame, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import type { StorefrontHomeData } from "@core/application/use-cases/catalog/catalog.use-cases";
import { createCatalogUseCases } from "@infra/factories/catalog.factory";
import { ProductCard } from "@presentation/components/store/product-card";
import { Badge } from "@presentation/components/ui/badge";
import { StoreImage } from "@presentation/components/ui/store-image";
import { isSafeRenderableImageUrl } from "@presentation/lib/image-url";

export const dynamic = "force-dynamic";

async function loadHomeData(): Promise<StorefrontHomeData> {
  try {
    const catalog = createCatalogUseCases();
    return await catalog.getStorefrontHome.execute();
  } catch {
    return {
      heroBanner: null,
      secondaryBanner: null,
      collections: [],
      featuredDrops: [],
      latestProducts: [],
    };
  }
}

export default async function HomePage() {
  const data = await loadHomeData();

  const heroTitle = data.heroBanner?.title ?? "DROP 01 — NEO TOKYO STREET";
  const heroSubtitle =
    data.heroBanner?.subtitle ??
    "Estampas de anime, fotorrealismo e arte autoral impressas em alta definição sobre algodão pesado 240g/m².";
  const heroCtaLabel = data.heroBanner?.ctaLabel ?? "Explorar Catálogo";
  const heroCtaUrl = data.heroBanner?.ctaUrl ?? "/catalogo";

  return (
    <main>
      {/* Hero Editorial Streetwear */}
      <section className="relative overflow-hidden border-b border-accent/20 bg-zinc-950/60">
        {isSafeRenderableImageUrl(data.heroBanner?.imageUrl) && (
          <StoreImage
            src={data.heroBanner.imageUrl}
            alt={heroTitle}
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-35"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/90 via-background/25 to-transparent"
        />
        <div className="relative container flex min-h-[70vh] flex-col justify-center py-20">
          <Badge className="w-fit">Tiragem Limitada • Alta Definição</Badge>
          <h1 className="mt-5 max-w-3xl text-4xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl">
            {heroTitle}
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            {heroSubtitle}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={heroCtaUrl}
              className="inline-flex h-12 items-center gap-2 rounded-md bg-accent px-6 text-xs font-bold uppercase tracking-[0.18em] text-accent-foreground transition-colors hover:bg-accent/90"
            >
              {heroCtaLabel}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/catalogo?drops=true"
              className="inline-flex h-12 items-center gap-2 rounded-md border border-border bg-background/60 px-6 text-xs font-bold uppercase tracking-[0.18em] text-foreground backdrop-blur transition-colors hover:bg-secondary"
            >
              <Flame className="h-4 w-4 text-accent" />
              Ver Drops
            </Link>
          </div>
        </div>
      </section>

      {/* Coleções por Tema */}
      <section className="container py-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
              Curadoria Visual
            </p>
            <h2 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-3xl">
              Coleções em Destaque
            </h2>
          </div>
          <Link
            href="/catalogo"
            className="text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
          >
            Ver todas →
          </Link>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {(data.collections.length > 0
            ? data.collections.slice(0, 3)
            : [
                {
                  id: "fallback-anime",
                  name: "Anime",
                  slug: "anime",
                  description: "Estética cyberpunk, traço autoral e referências mangá.",
                  bannerImageUrl: null,
                  isFeatured: true,
                },
                {
                  id: "fallback-foto",
                  name: "Fotorrealismo",
                  slug: "fotorrealismo",
                  description: "Impressão HD com profundidade de cor em malha pesada.",
                  bannerImageUrl: null,
                  isFeatured: true,
                },
                {
                  id: "fallback-autoral",
                  name: "Arte Autoral",
                  slug: "arte-autoral",
                  description: "Peças numeradas assinadas por artistas independentes.",
                  bannerImageUrl: null,
                  isFeatured: true,
                },
              ]
          ).map((collection) => (
            <Link
              key={collection.id}
              href={`/catalogo?colecao=${collection.slug}`}
              className="group relative flex min-h-48 flex-col justify-end overflow-hidden rounded-xl border border-border/80 bg-gradient-to-br from-zinc-900/80 via-zinc-950/85 to-black/85 p-6 backdrop-blur-[2px] transition-all hover:border-accent/60 hover:shadow-[0_0_28px_-10px_rgba(225,29,72,0.5)]"
            >
              {isSafeRenderableImageUrl(collection.bannerImageUrl) && (
                <StoreImage
                  src={collection.bannerImageUrl}
                  alt={collection.name}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover opacity-35 transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <div className="relative">
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">
                  Coleção
                </span>
                <h3 className="mt-1 text-2xl font-black uppercase tracking-tight text-foreground">
                  {collection.name}
                </h3>
                {collection.description && (
                  <p className="mt-2 text-xs text-zinc-300">{collection.description}</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Lançamentos / Drops */}
      <section className="border-t border-border/70 bg-card/40 py-16 backdrop-blur-[2px]">
        <div className="container">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-accent">
                <Sparkles className="h-3.5 w-3.5" />
                Lançamentos
              </p>
              <h2 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-3xl">
                Novidades &amp; Drops
              </h2>
            </div>
            <Link
              href="/catalogo"
              className="text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              Explorar tudo →
            </Link>
          </div>

          {data.latestProducts.length > 0 ? (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {data.latestProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-border p-10 text-center">
              <p className="text-sm font-semibold uppercase tracking-wider text-foreground">
                Primeiro Drop em preparação
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Cadastre produtos no Painel Administrativo ou rode o seed do banco no Docker WSL
                para exibir as peças aqui.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Faixa de Confiança */}
      <section className="border-t border-border py-10">
        <div className="container grid gap-6 text-center sm:grid-cols-3">
          <div className="space-y-1">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-foreground">
              Malha Pesada 240g/m²
            </p>
            <p className="text-xs text-muted-foreground">
              Caimento oversized estruturado e estampa de altíssima durabilidade.
            </p>
          </div>
          <div className="space-y-1">
            <p className="inline-flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-[0.18em] text-foreground">
              <ShieldCheck className="h-4 w-4 text-accent" />
              Checkout Blindado
            </p>
            <p className="text-xs text-muted-foreground">
              Pix, Cartão e Boleto via Mercado Pago com proteção anti-fraude.
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-foreground">
              Envio para Todo Brasil
            </p>
            <p className="text-xs text-muted-foreground">
              Cálculo em tempo real via Correios e Melhor Envio com rastreio.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
