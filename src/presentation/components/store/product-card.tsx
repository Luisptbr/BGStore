import Link from "next/link";
import type { CatalogProductSummary } from "@core/application/ports/catalog.ports";
import { Money } from "@core/domain/value-objects/money";
import { Badge } from "@presentation/components/ui/badge";
import { StoreImage } from "@presentation/components/ui/store-image";
import { isSafeRenderableImageUrl } from "@presentation/lib/image-url";

interface ProductCardProps {
  product: CatalogProductSummary;
}

/**
 * Card de produto streetwear focado na exibição da arte da peça em alta definição.
 * Desenvolvedor: Luis "BG"
 */
export function ProductCard({ product }: ProductCardProps) {
  const priceLabel = Money.fromCents(product.basePriceCents).formatBRL();
  const compareAtLabel = product.compareAtPriceCents
    ? Money.fromCents(product.compareAtPriceCents).formatBRL()
    : null;

  const discountPercent =
    product.compareAtPriceCents && product.compareAtPriceCents > product.basePriceCents
      ? Math.round(
          ((product.compareAtPriceCents - product.basePriceCents) / product.compareAtPriceCents) *
            100,
        )
      : null;

  const isSoldOut = product.totalAvailableStock <= 0;

  return (
    <Link
      href={`/produto/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card/85 backdrop-blur-sm transition-all hover:border-accent/60 hover:shadow-[0_0_24px_-10px_rgba(225,29,72,0.5)]"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-zinc-950">
        {isSafeRenderableImageUrl(product.primaryImageUrl) ? (
          <StoreImage
            src={product.primaryImageUrl}
            alt={product.primaryImageAlt ?? product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-900 to-zinc-950 p-6 text-center text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Arte em alta resolução
          </div>
        )}

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.isDrop && <Badge>Drop</Badge>}
          {discountPercent && (
            <Badge variant="secondary">-{discountPercent}%</Badge>
          )}
          {isSoldOut && (
            <Badge variant="outline" className="bg-background/90">
              Esgotado
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          {product.collectionName && (
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">
              {product.collectionName}
            </p>
          )}
          <h3 className="mt-1 line-clamp-2 text-sm font-bold uppercase tracking-wide text-foreground group-hover:text-accent">
            {product.name}
          </h3>
          {product.artistName && (
            <p className="mt-1 text-xs text-muted-foreground">Arte por {product.artistName}</p>
          )}
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-black text-foreground">{priceLabel}</span>
            {compareAtLabel && (
              <span className="text-xs text-muted-foreground line-through">{compareAtLabel}</span>
            )}
          </div>

          {product.availableSizes.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {product.availableSizes.map((size) => (
                <span
                  key={size}
                  className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground"
                >
                  {size}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
