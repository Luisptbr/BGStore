"use client";

import { Truck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { AdminOrderListItem } from "@core/application/ports/admin.ports";
import { Money } from "@core/domain/value-objects/money";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";

export default function AdminPedidosPage() {
  const [orders, setOrders] = useState<AdminOrderListItem[]>([]);
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    const response = await fetch("/api/v1/admin/orders", { cache: "no-store" });
    if (response.ok) {
      const data = (await response.json()) as { orders: AdminOrderListItem[] };
      setOrders(data.orders);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function updateOrder(
    orderId: string,
    status: "PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED",
  ) {
    setFeedback(null);
    setError(null);

    const response = await fetch(`/api/v1/admin/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        trackingCode: trackingDraft[orderId] || undefined,
      }),
    });

    const data = (await response.json()) as { error?: { message?: string } };
    if (response.ok) {
      setFeedback(`Pedido atualizado para ${status}.`);
      await loadOrders();
    } else {
      setError(data.error?.message ?? "Não foi possível atualizar o pedido.");
    }
  }

  return (
    <div className="space-y-4">
      {feedback && <Alert variant="success">{feedback}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}

      {orders.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum pedido registrado até o momento.</p>
      ) : (
        orders.map((order) => (
          <Card key={order.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black uppercase">{order.orderNumber}</p>
                  <p className="text-xs text-muted-foreground">
                    {order.customerName} ({order.customerEmail}) • {order.itemsCount} item(ns)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{order.status}</Badge>
                  <span className="text-sm font-black">
                    {Money.fromCents(order.totalCents).formatBRL()}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                <Input
                  placeholder="Código de rastreio (ex: BR123456789BR)"
                  value={trackingDraft[order.id] ?? order.trackingCode ?? ""}
                  onChange={(e) =>
                    setTrackingDraft((prev) => ({
                      ...prev,
                      [order.id]: e.target.value.toUpperCase(),
                    }))
                  }
                  className="max-w-xs"
                />
                <Button size="sm" variant="secondary" onClick={() => updateOrder(order.id, "PREPARING")}>
                  Separando
                </Button>
                <Button size="sm" onClick={() => updateOrder(order.id, "SHIPPED")}>
                  <Truck className="h-3.5 w-3.5" />
                  Marcar Enviado
                </Button>
                <Button size="sm" variant="outline" onClick={() => updateOrder(order.id, "DELIVERED")}>
                  Entregue
                </Button>
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
