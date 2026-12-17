"use client";

import { ArrowRight, ShoppingBag, Tag, Trash2, Truck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { CartView, ShippingQuoteOption } from "@core/application/ports/cart.ports";
import { Money } from "@core/domain/value-objects/money";
import { TurnstileWidget } from "@presentation/components/security/turnstile-widget";
import { Alert } from "@presentation/components/ui/alert";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";
import { StoreImage } from "@presentation/components/ui/store-image";
import { isSafeRenderableImageUrl } from "@presentation/lib/image-url";

interface AppliedCouponState {
  code: string;
  description: string | null;
  discountCents: number;
}

export default function CarrinhoPage() {
  const [cart, setCart] = useState<CartView | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [zipCode, setZipCode] = useState("");
  const [quotes, setQuotes] = useState<ShippingQuoteOption[]>([]);
  const [selectedShipping, setSelectedShipping] = useState<ShippingQuoteOption | null>(null);
  const [quotingShipping, setQuotingShipping] = useState(false);

  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const loadCart = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/cart", { cache: "no-store" });
      if (response.ok) {
        const data = (await response.json()) as { cart: CartView };
        setCart(data.cart);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  async function updateQuantity(variantId: string, quantity: number) {
    setErrorMessage(null);
    const response = await fetch("/api/v1/cart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId, quantity }),
    });

    const data = (await response.json()) as { cart?: CartView; error?: { message?: string } };
    if (response.ok && data.cart) {
      setCart(data.cart);
      setAppliedCoupon(null);
      setSelectedShipping(null);
      setQuotes([]);
    } else {
      setErrorMessage(data.error?.message ?? "Não foi possível atualizar a quantidade.");
    }
  }

  async function removeItem(variantId: string) {
    setErrorMessage(null);
    const response = await fetch("/api/v1/cart", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId }),
    });

    const data = (await response.json()) as { cart?: CartView };
    if (response.ok && data.cart) {
      setCart(data.cart);
      setAppliedCoupon(null);
      setSelectedShipping(null);
      setQuotes([]);
    }
  }

  async function handleQuoteShipping(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setQuotingShipping(true);

    try {
      const response = await fetch("/api/v1/shipping/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zipCode }),
      });

      const data = (await response.json()) as {
        quotes?: ShippingQuoteOption[];
        error?: { message?: string };
      };

      if (response.ok && data.quotes) {
        setQuotes(data.quotes);
        setSelectedShipping(data.quotes[0] ?? null);
      } else {
        setErrorMessage(data.error?.message ?? "Não foi possível calcular o frete.");
      }
    } finally {
      setQuotingShipping(false);
    }
  }

  async function handleApplyCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCouponError(null);

    if (captchaRequired && !turnstileToken) {
      setCouponError("Complete a verificação anti-bot para validar o cupom.");
      return;
    }

    setValidatingCoupon(true);
    try {
      const response = await fetch("/api/v1/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCode,
          ...(captchaRequired ? { turnstileToken } : {}),
        }),
      });

      const data = (await response.json()) as {
        coupon?: AppliedCouponState;
        error?: { code?: string; message?: string };
      };

      if (response.ok && data.coupon) {
        setAppliedCoupon(data.coupon);
      } else {
        if (
          data.error?.code === "TURNSTILE_REQUIRED" ||
          data.error?.code === "TURNSTILE_FAILED"
        ) {
          setCaptchaRequired(true);
          setTurnstileResetKey((prev) => prev + 1);
        }
        setAppliedCoupon(null);
        setCouponError(data.error?.message ?? "Cupom inválido.");
      }
    } finally {
      setValidatingCoupon(false);
    }
  }

  const subtotalCents = cart?.subtotalCents ?? 0;
  const discountCents = appliedCoupon?.discountCents ?? 0;
  const shippingCents = selectedShipping?.priceCents ?? 0;
  const totalCents = Math.max(0, subtotalCents - discountCents) + shippingCents;

  const checkoutParams = new URLSearchParams();
  if (appliedCoupon?.code) {
    checkoutParams.set("cupom", appliedCoupon.code);
  }
  if (selectedShipping?.serviceId) {
    checkoutParams.set("frete", selectedShipping.serviceId);
  }
  const checkoutHref = `/checkout${checkoutParams.toString() ? `?${checkoutParams.toString()}` : ""}`;

  return (
    <main className="container py-10">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Sua Sacola</p>
        <h1 className="mt-1 text-3xl font-black uppercase tracking-tight">Carrinho de Compras</h1>
      </div>

      {errorMessage && (
        <Alert variant="destructive" className="mt-6">
          {errorMessage}
        </Alert>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Carregando sua sacola...</p>
      ) : !cart || cart.items.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-border p-12 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-4 text-base font-bold uppercase tracking-wider">
            Sua sacola está vazia
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Explore os drops e estampas autorais da Chatuba Store.
          </p>
          <Link
            href="/catalogo"
            className="mt-6 inline-flex h-11 items-center justify-center rounded-md bg-accent px-6 text-xs font-bold uppercase tracking-wider text-accent-foreground"
          >
            Explorar Catálogo
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
          {/* Lista de Itens */}
          <section className="space-y-4">
            {cart.items.map((item) => (
              <div
                key={item.variantId}
                className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center"
              >
                <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-950">
                  {isSafeRenderableImageUrl(item.imageUrl) ? (
                    <StoreImage
                      src={item.imageUrl}
                      alt={item.productName}
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  ) : null}
                </div>

                <div className="flex-1 space-y-1">
                  <Link
                    href={`/produto/${item.productSlug}`}
                    className="text-sm font-bold uppercase tracking-wide hover:text-accent"
                  >
                    {item.productName}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    Tamanho: <strong className="text-foreground">{item.size}</strong> • Cor:{" "}
                    <strong className="text-foreground">{item.colorName}</strong>
                  </p>
                  <p className="text-xs text-muted-foreground">SKU: {item.sku}</p>
                  <p className="pt-1 text-sm font-black">
                    {Money.fromCents(item.unitPriceCents).formatBRL()}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <div className="inline-flex h-9 items-center rounded-md border border-border bg-background">
                    <button
                      type="button"
                      aria-label="Diminuir"
                      onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                      className="px-2.5 text-sm font-bold hover:text-accent"
                    >
                      -
                    </button>
                    <span className="min-w-7 text-center text-xs font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      aria-label="Aumentar"
                      onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                      className="px-2.5 text-sm font-bold hover:text-accent"
                    >
                      +
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-black">
                      {Money.fromCents(item.lineTotalCents).formatBRL()}
                    </span>
                    <button
                      type="button"
                      aria-label="Remover item"
                      onClick={() => removeItem(item.variantId)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Resumo, Frete e Cupom */}
          <aside className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Truck className="h-4 w-4 text-accent" />
                  Calcular Frete
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={handleQuoteShipping} className="flex gap-2">
                  <Input
                    value={zipCode}
                    onChange={(e) => setZipCode(e.target.value)}
                    placeholder="00000-000"
                    maxLength={9}
                    required
                  />
                  <Button type="submit" variant="secondary" disabled={quotingShipping}>
                    {quotingShipping ? "..." : "Calcular"}
                  </Button>
                </form>

                {quotes.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {quotes.map((quote) => (
                      <label
                        key={quote.serviceId}
                        className={`flex cursor-pointer items-center justify-between rounded-lg border p-2.5 text-xs ${
                          selectedShipping?.serviceId === quote.serviceId
                            ? "border-accent bg-secondary/70"
                            : "border-border"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="shipping"
                            checked={selectedShipping?.serviceId === quote.serviceId}
                            onChange={() => setSelectedShipping(quote)}
                            className="accent-accent"
                          />
                          <span>
                            <strong className="block text-foreground">
                              {quote.carrier} — {quote.serviceName}
                            </strong>
                            <span className="text-muted-foreground">
                              Até {quote.estimatedDays} dia(s) úteis
                            </span>
                          </span>
                        </span>
                        <span className="font-bold text-foreground">
                          {Money.fromCents(quote.priceCents).formatBRL()}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Tag className="h-4 w-4 text-accent" />
                  Cupom de Desconto
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={handleApplyCoupon} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="coupon-input">Código do cupom</Label>
                    <div className="flex gap-2">
                      <Input
                        id="coupon-input"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="Ex: BEMVINDO10"
                      />
                      <Button type="submit" variant="secondary" disabled={validatingCoupon}>
                        {validatingCoupon ? "..." : "Aplicar"}
                      </Button>
                    </div>
                  </div>

                  {captchaRequired && (
                    <TurnstileWidget
                      action="checkout"
                      onVerify={setTurnstileToken}
                      resetKey={turnstileResetKey}
                    />
                  )}
                </form>

                {couponError && <Alert variant="destructive">{couponError}</Alert>}
                {appliedCoupon && (
                  <Alert variant="success">
                    Cupom <strong>{appliedCoupon.code}</strong> aplicado (-
                    {Money.fromCents(appliedCoupon.discountCents).formatBRL()})
                  </Alert>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Resumo do Pedido</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal ({cart.totalItems} item(ns))</span>
                  <span className="text-foreground">
                    {Money.fromCents(subtotalCents).formatBRL()}
                  </span>
                </div>

                {discountCents > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Desconto ({appliedCoupon?.code})</span>
                    <span>-{Money.fromCents(discountCents).formatBRL()}</span>
                  </div>
                )}

                <div className="flex justify-between text-muted-foreground">
                  <span>Frete</span>
                  <span className="text-foreground">
                    {selectedShipping
                      ? Money.fromCents(shippingCents).formatBRL()
                      : "Calcular no CEP"}
                  </span>
                </div>

                <div className="flex justify-between border-t border-border pt-3 text-base font-black">
                  <span>Total estimado</span>
                  <span>{Money.fromCents(totalCents).formatBRL()}</span>
                </div>

                <Link
                  href={checkoutHref}
                  className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-accent text-xs font-bold uppercase tracking-[0.18em] text-accent-foreground transition-colors hover:bg-accent/90"
                >
                  Finalizar Compra Segura
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </CardContent>
            </Card>
          </aside>
        </div>
      )}
    </main>
  );
}
