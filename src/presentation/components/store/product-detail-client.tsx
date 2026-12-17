"use client";

import { Check, Ruler, ShoppingBag, ZoomIn, ZoomOut } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type MouseEvent } from "react";
import type { ProductDetail } from "@core/application/ports/catalog.ports";
import { Money } from "@core/domain/value-objects/money";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { StoreImage } from "@presentation/components/ui/store-image";
import { isSafeRenderableImageUrl } from "@presentation/lib/image-url";

interface ProductDetailClientProps {
  product: ProductDetail;
}

/**
 * Experiência interativa da página de produto:
 * - Galeria HD com zoom no cursor para inspecionar estampas anime/fotorrealismo
 * - Seletor de cor e tamanho com estoque disponível real (stock - reserved)
 * - Guia de medidas streetwear
 * Desenvolvedor: Luis "BG"
 */
export function ProductDetailClient({ product }: ProductDetailClientProps) {
  const uniqueColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const variant of product.variants) {
      if (!map.has(variant.colorName)) {
        map.set(variant.colorName, variant.colorHex);
      }
    }
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [product.variants]);

  const initialVariant =
    product.variants.find((v) => v.availableStock > 0) ?? product.variants[0] ?? null;

  const [selectedColor, setSelectedColor] = useState<string>(
    initialVariant?.colorName ?? uniqueColors[0]?.name ?? "",
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string>(initialVariant?.id ?? "");
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [zoomEnabled, setZoomEnabled] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const variantsForColor = useMemo(
    () => product.variants.filter((v) => v.colorName === selectedColor),
    [product.variants, selectedColor],
  );

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? variantsForColor[0] ?? null;

  const filteredImages = useMemo(() => {
    const colorImages = product.images.filter(
      (img) => !img.variantColor || img.variantColor === selectedColor,
    );
    return colorImages.length > 0 ? colorImages : product.images;
  }, [product.images, selectedColor]);

  const activeImage = filteredImages[activeImageIndex] ?? filteredImages[0] ?? null;

  const effectivePriceCents = selectedVariant?.effectivePriceCents ?? product.basePriceCents;
  const priceLabel = Money.fromCents(effectivePriceCents).formatBRL();
  const compareAtLabel = product.compareAtPriceCents
    ? Money.fromCents(product.compareAtPriceCents).formatBRL()
    : null;

  function handleColorSelect(colorName: string) {
    setSelectedColor(colorName);
    setActiveImageIndex(0);
    const matching = product.variants.filter((v) => v.colorName === colorName);
    const firstAvailable = matching.find((v) => v.availableStock > 0) ?? matching[0];
    if (firstAvailable) {
      setSelectedVariantId(firstAvailable.id);
      setQuantity(1);
    }
  }

  function handleMouseMove(event: MouseEvent<HTMLDivElement>) {
    if (!zoomEnabled) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  }

  async function handleAddToCart() {
    if (!selectedVariant || selectedVariant.availableStock <= 0) {
      return;
    }

    setAdding(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/v1/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: selectedVariant.id,
          quantity,
        }),
      });

      const data = (await response.json()) as { error?: { message?: string } };

      if (response.ok) {
        setFeedback({
          type: "success",
          message: "Peça adicionada à sua sacola!",
        });
      } else {
        setFeedback({
          type: "error",
          message: data.error?.message ?? "Não foi possível adicionar à sacola.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Erro de conexão ao adicionar à sacola.",
      });
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-2">
      {/* Galeria HD com Zoom */}
      <div className="space-y-4">
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setZoomEnabled(false)}
          onClick={() => setZoomEnabled((prev) => !prev)}
          className="relative aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-xl border border-border bg-zinc-950"
        >
          {activeImage && isSafeRenderableImageUrl(activeImage.url) ? (
            <StoreImage
              src={activeImage.url}
              alt={activeImage.altText}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              style={
                zoomEnabled
                  ? {
                      transform: "scale(2.1)",
                      transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                    }
                  : undefined
              }
              className="object-cover transition-transform duration-150"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Sem imagem cadastrada
            </div>
          )}

          <button
            type="button"
            aria-label={zoomEnabled ? "Desativar zoom" : "Ativar zoom"}
            onClick={(e) => {
              e.stopPropagation();
              setZoomEnabled((prev) => !prev);
            }}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-md border border-border bg-background/85 px-3 py-1.5 text-xs font-semibold text-foreground backdrop-blur"
          >
            {zoomEnabled ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
            {zoomEnabled ? "Reduzir" : "Zoom HD"}
          </button>
        </div>

        {filteredImages.length > 1 && (
          <div className="grid grid-cols-5 gap-2.5">
            {filteredImages.map((image, idx) => (
              <button
                key={image.id}
                type="button"
                onClick={() => {
                  setActiveImageIndex(idx);
                  setZoomEnabled(false);
                }}
                className={`relative aspect-square overflow-hidden rounded-lg border transition-all ${
                  idx === activeImageIndex
                    ? "border-accent ring-2 ring-accent/40"
                    : "border-border opacity-75 hover:opacity-100"
                }`}
              >
                {isSafeRenderableImageUrl(image.url) && (
                  <StoreImage
                    src={image.url}
                    alt={image.altText}
                    fill
                    sizes="120px"
                    className="object-cover"
                  />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Informações, Variantes e Compra */}
      <div className="space-y-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {product.collectionName && (
              <Link
                href={`/catalogo?colecao=${product.collectionSlug ?? ""}`}
                className="text-xs font-bold uppercase tracking-[0.2em] text-accent hover:underline"
              >
                {product.collectionName}
              </Link>
            )}
            {product.isDrop && <Badge>Drop Limitado</Badge>}
          </div>

          <h1 className="mt-2 text-3xl font-black uppercase tracking-tight sm:text-4xl">
            {product.name}
          </h1>

          {product.artistName && (
            <p className="mt-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Arte autoral por <strong className="text-foreground">{product.artistName}</strong>
            </p>
          )}

          <div className="mt-4 flex items-baseline gap-3">
            <span className="text-3xl font-black text-foreground">{priceLabel}</span>
            {compareAtLabel && (
              <span className="text-base text-muted-foreground line-through">
                {compareAtLabel}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Pix com aprovação imediata, Cartão de Crédito ou Boleto via Mercado Pago.
          </p>
        </div>

        {/* Seleção de Cor */}
        {uniqueColors.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Cor: <span className="text-foreground">{selectedColor}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {uniqueColors.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  onClick={() => handleColorSelect(color.name)}
                  className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    color.name === selectedColor
                      ? "border-accent bg-secondary text-foreground"
                      : "border-border text-muted-foreground hover:border-foreground/40"
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/20"
                    style={{ backgroundColor: color.hex }}
                  />
                  {color.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Seleção de Tamanho + Guia de Medidas */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Tamanho
            </p>
            <button
              type="button"
              onClick={() => setShowSizeGuide((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
            >
              <Ruler className="h-3.5 w-3.5" />
              {showSizeGuide ? "Ocultar guia de medidas" : "Guia de medidas"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {variantsForColor.map((variant) => {
              const outOfStock = variant.availableStock <= 0;
              const isSelected = selectedVariant?.id === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    setSelectedVariantId(variant.id);
                    setQuantity(1);
                  }}
                  className={`min-w-[3.25rem] rounded-md border px-3 py-2 text-xs font-bold uppercase transition-colors ${
                    outOfStock
                      ? "cursor-not-allowed border-border/50 text-muted-foreground/40 line-through"
                      : isSelected
                        ? "border-accent bg-accent text-accent-foreground"
                        : "border-border bg-card text-foreground hover:border-accent/60"
                  }`}
                >
                  {variant.size}
                </button>
              );
            })}
          </div>

          {selectedVariant && (
            <p className="text-xs text-muted-foreground">
              {selectedVariant.availableStock <= 0 ? (
                <span className="font-semibold text-destructive">Tamanho esgotado no momento.</span>
              ) : selectedVariant.availableStock <= 5 ? (
                <span className="font-semibold text-amber-400">
                  Últimas {selectedVariant.availableStock} unidades disponíveis (SKU:{" "}
                  {selectedVariant.sku})
                </span>
              ) : (
                <span>
                  Em estoque ({selectedVariant.availableStock} disponíveis • SKU:{" "}
                  {selectedVariant.sku})
                </span>
              )}
            </p>
          )}
        </div>

        {/* Tabela de Medidas */}
        {showSizeGuide && (
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-foreground">
              Guia de Medidas Streetwear (em cm)
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4">Tamanho</th>
                    <th className="py-2 pr-4">Largura (Tórax)</th>
                    <th className="py-2 pr-4">Comprimento</th>
                    <th className="py-2">Manga</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {product.sizeGuide.map((row) => (
                    <tr key={row.size}>
                      <td className="py-2 pr-4 font-bold text-foreground">{row.size}</td>
                      <td className="py-2 pr-4 text-muted-foreground">{row.widthCm} cm</td>
                      <td className="py-2 pr-4 text-muted-foreground">{row.lengthCm} cm</td>
                      <td className="py-2 text-muted-foreground">{row.sleeveCm} cm</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Quantidade + Botão Comprar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex h-11 items-center rounded-md border border-border bg-card">
            <button
              type="button"
              aria-label="Diminuir quantidade"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="px-3 text-base font-bold hover:text-accent"
            >
              -
            </button>
            <span className="min-w-8 text-center text-sm font-bold">{quantity}</span>
            <button
              type="button"
              aria-label="Aumentar quantidade"
              onClick={() =>
                setQuantity((q) =>
                  Math.min(selectedVariant?.availableStock ?? 1, q + 1),
                )
              }
              className="px-3 text-base font-bold hover:text-accent"
            >
              +
            </button>
          </div>

          <Button
            size="lg"
            className="flex-1"
            disabled={adding || !selectedVariant || selectedVariant.availableStock <= 0}
            onClick={handleAddToCart}
          >
            <ShoppingBag className="h-4 w-4" />
            {adding ? "Adicionando..." : "Adicionar à Sacola"}
          </Button>
        </div>

        {feedback && (
          <Alert variant={feedback.type === "success" ? "success" : "destructive"}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                {feedback.type === "success" && <Check className="h-4 w-4" />}
                {feedback.message}
              </span>
              {feedback.type === "success" && (
                <Link href="/carrinho" className="font-bold underline">
                  Ver sacola →
                </Link>
              )}
            </div>
          </Alert>
        )}

        {/* Descrição & Composição */}
        <div className="space-y-3 border-t border-border pt-6 text-sm text-muted-foreground">
          <h2 className="text-xs font-black uppercase tracking-[0.18em] text-foreground">
            Detalhes da Peça
          </h2>
          <p className="whitespace-pre-line leading-relaxed">{product.description}</p>
          {product.fabricComposition && (
            <p className="text-xs">
              <strong className="text-foreground">Composição:</strong> {product.fabricComposition}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
