"use client";

import { Copy, Package, Truck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getOrderStatusPresentation,
  type CustomerOrderView,
} from "@core/application/use-cases/orders/customer-orders.use-cases";
import { Money } from "@core/domain/value-objects/money";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";

const TIMELINE_STEPS = ["Pedido", "Pago", "Separando", "Enviado", "Entregue"];

export default function MeusPedidosPage() {
  const [orders, setOrders] = useState<CustomerOrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    async function fetchOrders() {
      setLoading(true);
      try {
        const response = await fetch("/api/v1/orders", { cache: "no-store" });
        if (response.ok) {
          const data = (await response.json()) as { orders: CustomerOrderView[] };
          setOrders(data.orders);
        }
      } finally {
        setLoading(false);
      }
    }

    void fetchOrders();
  }, []);

  if (loading) {
    return <p className="text-sm text-muted-foreground">Carregando histórico de pedidos...</p>;
  }

  if (orders.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-12 text-center">
        <Package className="mx-auto h-10 w-10 text-muted-foreground" />
        <p className="mt-4 text-base font-bold uppercase tracking-wider">
          Você ainda não possui pedidos
        </p>
        <Link
          href="/catalogo"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-accent px-5 text-xs font-bold uppercase tracking-wider text-accent-foreground"
        >
          Explorar Catálogo
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {orders.map((order) => {
        const statusMeta = getOrderStatusPresentation(order.status);

        return (
          <Card key={order.id}>
            <CardHeader className="flex flex-col gap-3 border-b border-border/70 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs text-muted-foreground">
                  Pedido realizado em{" "}
                  {new Date(order.createdAt).toLocaleDateString("pt-BR")}
                </p>
                <CardTitle className="mt-0.5 text-lg">{order.orderNumber}</CardTitle>
              </div>
              <div className="flex items-center gap-3">
                <Badge
                  variant={
                    statusMeta.tone === "success"
                      ? "default"
                      : statusMeta.tone === "danger"
                        ? "outline"
                        : "secondary"
                  }
                >
                  {statusMeta.label}
                </Badge>
                <span className="text-base font-black">
                  {Money.fromCents(order.totalCents).formatBRL()}
                </span>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 pt-5">
              {/* Linha do tempo */}
              {statusMeta.stepIndex >= 0 && (
                <div className="grid grid-cols-5 gap-2 text-center text-[11px]">
                  {TIMELINE_STEPS.map((label, idx) => {
                    const reached = idx <= statusMeta.stepIndex;
                    return (
                      <div key={label} className="space-y-1.5">
                        <div
                          className={`h-1.5 w-full rounded-full ${
                            reached ? "bg-accent" : "bg-secondary"
                          }`}
                        />
                        <span
                          className={
                            reached ? "font-bold text-foreground" : "text-muted-foreground"
                          }
                        >
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Rastreamento */}
              {order.trackingCode && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/40 bg-accent/5 px-4 py-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-accent" />
                    <span>
                      Rastreio ({order.shippingCarrier} — {order.shippingService}):{" "}
                      <strong className="font-mono text-foreground">{order.trackingCode}</strong>
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await navigator.clipboard.writeText(order.trackingCode ?? "");
                      setCopiedId(order.id);
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedId === order.id ? "Copiado!" : "Copiar código"}
                  </Button>
                </div>
              )}

              {/* Itens */}
              <div className="divide-y divide-border/60 text-xs">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-bold uppercase text-foreground">{item.productName}</p>
                      <p className="text-muted-foreground">
                        {item.quantity}x • Tamanho {item.size} • Cor {item.color} (SKU {item.sku})
                      </p>
                    </div>
                    <span className="font-bold text-foreground">
                      {Money.fromCents(item.totalPriceCents).formatBRL()}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
