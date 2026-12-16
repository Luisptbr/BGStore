"use client";

import { CheckCircle2, Copy, CreditCard, Loader2, Lock, MapPin, QrCode, Receipt } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { CartView, ShippingQuoteOption } from "@core/application/ports/cart.ports";
import type {
  AddressRecord,
  GatewayPaymentCreationResult,
  OrderRecord,
  PaymentMethodValue,
} from "@core/application/ports/checkout.ports";
import { Money } from "@core/domain/value-objects/money";
import { TurnstileWidget } from "@presentation/components/security/turnstile-widget";
import { Alert } from "@presentation/components/ui/alert";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";
import { formatZipMask, useCepLookup } from "@presentation/hooks/use-cep-lookup";

function CheckoutContent() {
  const searchParams = useSearchParams();
  const initialCoupon = searchParams.get("cupom") ?? "";
  const initialShippingId = searchParams.get("frete") ?? "";

  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `chk-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  const [cart, setCart] = useState<CartView | null>(null);
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [showNewAddress, setShowNewAddress] = useState(false);

  const [quotes, setQuotes] = useState<ShippingQuoteOption[]>([]);
  const [selectedShippingId, setSelectedShippingId] = useState(initialShippingId);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue>("PIX");
  const [couponCode, setCouponCode] = useState(initialCoupon);

  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completed, setCompleted] = useState<{
    order: OrderRecord;
    payment: GatewayPaymentCreationResult;
  } | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);

  // Campos de novo endereço
  const { searchingCep, cepError, lookupCep } = useCepLookup();
  const [newAddress, setNewAddress] = useState({
    label: "Casa",
    recipient: "",
    zipCode: "",
    street: "",
    number: "",
    complement: "",
    neighborhood: "",
    city: "",
    state: "",
  });

  function handleCheckoutZipChange(rawValue: string) {
    const masked = formatZipMask(rawValue);
    setNewAddress((prev) => ({ ...prev, zipCode: masked }));

    void lookupCep(masked, (resolved) => {
      setNewAddress((prev) => ({
        ...prev,
        street: resolved.street || prev.street,
        neighborhood: resolved.neighborhood || prev.neighborhood,
        city: resolved.city,
        state: resolved.state,
      }));
    });
  }

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const [cartRes, addrRes] = await Promise.all([
        fetch("/api/v1/cart", { cache: "no-store" }),
        fetch("/api/v1/addresses", { cache: "no-store" }),
      ]);

      if (cartRes.ok) {
        const cartJson = (await cartRes.json()) as { cart: CartView };
        setCart(cartJson.cart);
      }

      if (addrRes.ok) {
        const addrJson = (await addrRes.json()) as { addresses: AddressRecord[] };
        setAddresses(addrJson.addresses);
        const defaultAddr =
          addrJson.addresses.find((a) => a.isDefault) ?? addrJson.addresses[0];
        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.id);
        } else {
          setShowNewAddress(true);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // Recalcula frete automaticamente ao selecionar endereço
  useEffect(() => {
    const selectedAddr = addresses.find((a) => a.id === selectedAddressId);
    if (!selectedAddr || !cart || cart.items.length === 0) {
      return;
    }

    async function quoteForAddress(zipCode: string) {
      const response = await fetch("/api/v1/shipping/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zipCode }),
      });
      if (response.ok) {
        const data = (await response.json()) as { quotes: ShippingQuoteOption[] };
        setQuotes(data.quotes);
        setSelectedShippingId((prev) =>
          data.quotes.some((q) => q.serviceId === prev)
            ? prev
            : (data.quotes[0]?.serviceId ?? ""),
        );
      }
    }

    void quoteForAddress(selectedAddr.zipCode);
  }, [addresses, selectedAddressId, cart]);

  async function handleSaveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const response = await fetch("/api/v1/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newAddress, isDefault: addresses.length === 0 }),
    });

    const data = (await response.json()) as {
      address?: AddressRecord;
      error?: { message?: string };
    };

    if (response.ok && data.address) {
      setAddresses((prev) => [data.address!, ...prev]);
      setSelectedAddressId(data.address.id);
      setShowNewAddress(false);
    } else {
      setErrorMessage(data.error?.message ?? "Não foi possível salvar o endereço.");
    }
  }

  async function handleFinishCheckout() {
    setErrorMessage(null);

    if (!selectedAddressId) {
      setErrorMessage("Selecione ou cadastre um endereço de entrega.");
      return;
    }
    if (!selectedShippingId) {
      setErrorMessage("Selecione uma modalidade de frete.");
      return;
    }
    if (captchaRequired && !turnstileToken) {
      setErrorMessage("Complete a verificação anti-bot para concluir o pedido.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/v1/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId: selectedAddressId,
          shippingServiceId: selectedShippingId,
          paymentMethod,
          ...(couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
          idempotencyKey: idempotencyKeyRef.current,
          ...(captchaRequired ? { turnstileToken } : {}),
        }),
      });

      const data = (await response.json()) as {
        order?: OrderRecord;
        payment?: GatewayPaymentCreationResult;
        error?: { code?: string; message?: string };
      };

      if (response.ok && data.order && data.payment) {
        setCompleted({ order: data.order, payment: data.payment });
        return;
      }

      if (
        data.error?.code === "TURNSTILE_REQUIRED" ||
        data.error?.code === "TURNSTILE_FAILED"
      ) {
        setCaptchaRequired(true);
        setTurnstileResetKey((prev) => prev + 1);
      }

      setErrorMessage(data.error?.message ?? "Não foi possível finalizar o pedido.");
    } catch {
      setErrorMessage("Falha de conexão durante o checkout. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Preparando checkout seguro...</p>;
  }

  if (completed) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <div className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            Pedido Registrado com Reserva de Estoque
          </div>
          <CardTitle>Pedido {completed.order.orderNumber}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-lg border border-border bg-background/70 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total confirmado pelo servidor</span>
              <strong className="text-foreground">
                {Money.fromCents(completed.order.totalCents).formatBRL()}
              </strong>
            </div>
            <div className="mt-1 flex justify-between text-xs text-muted-foreground">
              <span>Pagamento</span>
              <span>{completed.order.paymentMethod}</span>
            </div>
          </div>

          {completed.payment.pixQrCode && (
            <div className="space-y-3 rounded-xl border border-accent/40 bg-accent/5 p-4">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                <QrCode className="h-4 w-4 text-accent" />
                Pix Copia e Cola (expira em 30 minutos)
              </p>
              <code className="block break-all rounded-md border border-border bg-background p-3 text-xs text-muted-foreground">
                {completed.payment.pixQrCode}
              </code>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(completed.payment.pixQrCode ?? "");
                  setCopiedPix(true);
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedPix ? "Código Pix copiado!" : "Copiar código Pix"}
              </Button>
            </div>
          )}

          {completed.payment.boletoUrl && (
            <div className="space-y-2 rounded-xl border border-border p-4 text-xs">
              <p className="font-bold uppercase tracking-wider">Boleto Bancário gerado</p>
              <a
                href={completed.payment.boletoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex text-accent underline"
              >
                Abrir boleto para pagamento →
              </a>
            </div>
          )}

          <Link
            href="/minha-conta/pedidos"
            className="inline-flex h-11 w-full items-center justify-center rounded-md bg-accent text-xs font-bold uppercase tracking-wider text-accent-foreground"
          >
            Acompanhar meu pedido
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <Alert>
        Sua sacola está vazia.{" "}
        <Link href="/catalogo" className="font-bold underline">
          Voltar ao catálogo
        </Link>
      </Alert>
    );
  }

  const chosenQuote = quotes.find((q) => q.serviceId === selectedShippingId);
  const estimatedTotal = cart.subtotalCents + (chosenQuote?.priceCents ?? 0);

  return (
    <div className="space-y-6">
      {errorMessage && <Alert variant="destructive">{errorMessage}</Alert>}

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {/* 1. Endereço de Entrega */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <MapPin className="h-4 w-4 text-accent" />
                1. Endereço de Entrega
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowNewAddress((prev) => !prev)}
              >
                {showNewAddress ? "Fechar" : "+ Novo endereço"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {addresses.map((addr) => (
                <label
                  key={addr.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-xs ${
                    selectedAddressId === addr.id ? "border-accent bg-secondary/50" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="address"
                    checked={selectedAddressId === addr.id}
                    onChange={() => setSelectedAddressId(addr.id)}
                    className="mt-1 accent-accent"
                  />
                  <div>
                    <p className="font-bold uppercase text-foreground">
                      {addr.label} — {addr.recipient}
                    </p>
                    <p className="text-muted-foreground">
                      {addr.street}, {addr.number} {addr.complement ?? ""} — {addr.neighborhood}
                    </p>
                    <p className="text-muted-foreground">
                      {addr.city}/{addr.state} • CEP {addr.zipCode}
                    </p>
                  </div>
                </label>
              ))}

              {showNewAddress && (
                <form
                  onSubmit={handleSaveAddress}
                  className="grid gap-3 rounded-lg border border-border bg-background/70 p-4 sm:grid-cols-2"
                >
                  <div className="space-y-1">
                    <Label>Apelido</Label>
                    <Input
                      required
                      value={newAddress.label}
                      onChange={(e) => setNewAddress({ ...newAddress, label: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Destinatário</Label>
                    <Input
                      required
                      value={newAddress.recipient}
                      onChange={(e) => setNewAddress({ ...newAddress, recipient: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label>CEP</Label>
                      {searchingCep && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-accent">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Buscando...
                        </span>
                      )}
                    </div>
                    <Input
                      required
                      inputMode="numeric"
                      maxLength={9}
                      placeholder="01001-000"
                      value={newAddress.zipCode}
                      onChange={(e) => handleCheckoutZipChange(e.target.value)}
                    />
                    {cepError && <p className="text-[11px] text-destructive">{cepError}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label>Rua / Avenida</Label>
                    <Input
                      required
                      value={newAddress.street}
                      onChange={(e) => setNewAddress({ ...newAddress, street: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Número</Label>
                    <Input
                      required
                      value={newAddress.number}
                      onChange={(e) => setNewAddress({ ...newAddress, number: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Complemento</Label>
                    <Input
                      value={newAddress.complement}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, complement: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Bairro</Label>
                    <Input
                      required
                      value={newAddress.neighborhood}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, neighborhood: e.target.value })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <Label>Cidade</Label>
                      <Input
                        required
                        value={newAddress.city}
                        onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>UF</Label>
                      <Input
                        required
                        maxLength={2}
                        placeholder="SP"
                        value={newAddress.state}
                        onChange={(e) =>
                          setNewAddress({ ...newAddress, state: e.target.value.toUpperCase() })
                        }
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" size="sm">
                      Salvar endereço
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          {/* 2. Frete */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">2. Modalidade de Entrega</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {quotes.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Selecione um endereço acima para carregar as cotações de frete.
                </p>
              ) : (
                quotes.map((quote) => (
                  <label
                    key={quote.serviceId}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border p-3 text-xs ${
                      selectedShippingId === quote.serviceId
                        ? "border-accent bg-secondary/50"
                        : "border-border"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="shipping-method"
                        checked={selectedShippingId === quote.serviceId}
                        onChange={() => setSelectedShippingId(quote.serviceId)}
                        className="accent-accent"
                      />
                      <span>
                        <strong className="block text-foreground">
                          {quote.carrier} — {quote.serviceName}
                        </strong>
                        <span className="text-muted-foreground">
                          Entrega em até {quote.estimatedDays} dia(s) úteis
                        </span>
                      </span>
                    </span>
                    <span className="font-bold">
                      {Money.fromCents(quote.priceCents).formatBRL()}
                    </span>
                  </label>
                ))
              )}
            </CardContent>
          </Card>

          {/* 3. Pagamento */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">3. Forma de Pagamento (Mercado Pago)</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              {[
                { id: "PIX" as const, label: "Pix", desc: "Aprovação imediata", icon: QrCode },
                {
                  id: "CREDIT_CARD" as const,
                  label: "Cartão",
                  desc: "Crédito seguro",
                  icon: CreditCard,
                },
                { id: "BOLETO" as const, label: "Boleto", desc: "Vencimento 3 dias", icon: Receipt },
              ].map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPaymentMethod(option.id)}
                    className={`flex flex-col items-start rounded-lg border p-3.5 text-left transition-colors ${
                      paymentMethod === option.id
                        ? "border-accent bg-secondary/70"
                        : "border-border hover:border-foreground/40"
                    }`}
                  >
                    <Icon className="h-5 w-5 text-accent" />
                    <span className="mt-2 text-xs font-bold uppercase text-foreground">
                      {option.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{option.desc}</span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Resumo Seguro */}
        <aside>
          <Card className="sticky top-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Lock className="h-4 w-4 text-accent" />
                Resumo Validado no Servidor
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="space-y-2 border-b border-border pb-3 text-xs">
                {cart.items.map((item) => (
                  <div key={item.variantId} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">
                      {item.quantity}x {item.productName} ({item.size})
                    </span>
                    <span className="font-semibold text-foreground">
                      {Money.fromCents(item.lineTotalCents).formatBRL()}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="checkout-coupon">Cupom (opcional)</Label>
                <Input
                  id="checkout-coupon"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Ex: BEMVINDO10"
                />
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{Money.fromCents(cart.subtotalCents).formatBRL()}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Frete</span>
                  <span>
                    {chosenQuote ? Money.fromCents(chosenQuote.priceCents).formatBRL() : "--"}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-base font-black text-foreground">
                  <span>Total</span>
                  <span>{Money.fromCents(estimatedTotal).formatBRL()}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Descontos e valores finais são sempre recalculados de forma segura no servidor.
                </p>
              </div>

              {captchaRequired && (
                <TurnstileWidget
                  action="checkout"
                  onVerify={setTurnstileToken}
                  resetKey={turnstileResetKey}
                />
              )}

              <Button
                size="lg"
                className="w-full"
                disabled={submitting}
                onClick={handleFinishCheckout}
              >
                {submitting ? "Processando reserva..." : "Confirmar e Pagar"}
              </Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <main className="container py-10">
      <div className="mb-8 border-b border-border pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
          Checkout Blindado
        </p>
        <h1 className="mt-1 text-3xl font-black uppercase tracking-tight">Finalizar Pedido</h1>
      </div>

      <Suspense fallback={<div className="text-sm text-muted-foreground">Carregando...</div>}>
        <CheckoutContent />
      </Suspense>
    </main>
  );
}
