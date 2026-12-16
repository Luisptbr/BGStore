"use client";

import { useEffect, useState } from "react";
import type { AdminDashboardMetrics } from "@core/application/ports/admin.ports";
import { Money } from "@core/domain/value-objects/money";
import { Alert } from "@presentation/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";

export default function AdminDashboardPage() {
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const response = await fetch("/api/v1/admin/metrics", { cache: "no-store" });
      if (response.ok) {
        const data = (await response.json()) as { metrics: AdminDashboardMetrics };
        setMetrics(data.metrics);
      } else {
        setError("Não foi possível carregar métricas. Verifique se você está autenticado como ADMIN.");
      }
    }
    void load();
  }, []);

  if (error) {
    return <Alert variant="destructive">{error}</Alert>;
  }

  if (!metrics) {
    return <p className="text-sm text-muted-foreground">Carregando indicadores da loja...</p>;
  }

  const cards = [
    {
      label: "Receita Confirmada",
      value: Money.fromCents(metrics.paidRevenueCents).formatBRL(),
    },
    { label: "Pedidos Pagos", value: String(metrics.paidOrdersCount) },
    { label: "Pedidos Pendentes", value: String(metrics.pendingOrdersCount) },
    { label: "Produtos Ativos", value: String(metrics.activeProductsCount) },
    { label: "Variantes Estoque Baixo (≤5)", value: String(metrics.lowStockVariantsCount) },
    { label: "Cupons Ativos", value: String(metrics.activeCouponsCount) },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((item) => (
        <Card key={item.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-bold text-muted-foreground">{item.label}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-black text-foreground">{item.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
