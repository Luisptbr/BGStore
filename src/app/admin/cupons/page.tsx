"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminCouponListItem } from "@core/application/ports/admin.ports";
import { Money } from "@core/domain/value-objects/money";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";

export default function AdminCuponsPage() {
  const [coupons, setCoupons] = useState<AdminCouponListItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: "",
    description: "",
    discountType: "PERCENTAGE" as "PERCENTAGE" | "FIXED_CENTS",
    discountValue: "10",
    minOrderReais: "100",
    maxUses: "100",
    expiresAt: "",
  });

  const loadCoupons = useCallback(async () => {
    const response = await fetch("/api/v1/admin/coupons", { cache: "no-store" });
    if (response.ok) {
      const data = (await response.json()) as { coupons: AdminCouponListItem[] };
      setCoupons(data.coupons);
    }
  }, []);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const discountValue =
      form.discountType === "PERCENTAGE"
        ? Number.parseInt(form.discountValue, 10)
        : Math.round(Number(form.discountValue.replace(",", ".")) * 100);

    const response = await fetch("/api/v1/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: form.code,
        description: form.description || undefined,
        discountType: form.discountType,
        discountValue,
        minOrderCents: Math.round(Number(form.minOrderReais || "0") * 100),
        maxUses: form.maxUses ? Number.parseInt(form.maxUses, 10) : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      }),
    });

    const data = (await response.json()) as { error?: { message?: string } };
    if (response.ok) {
      setMessage("Cupom criado com sucesso!");
      setForm((prev) => ({ ...prev, code: "", description: "" }));
      await loadCoupons();
    } else {
      setError(data.error?.message ?? "Erro ao criar cupom.");
    }
  }

  async function toggleCoupon(coupon: AdminCouponListItem) {
    await fetch(`/api/v1/admin/coupons/${coupon.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !coupon.isActive }),
    });
    await loadCoupons();
  }

  return (
    <div className="space-y-6">
      {message && <Alert variant="success">{message}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-accent" />
            Criar Cupom de Desconto
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Código</Label>
              <Input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="DROP20"
              />
            </div>
            <div className="space-y-1">
              <Label>Tipo</Label>
              <select
                value={form.discountType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    discountType: e.target.value as "PERCENTAGE" | "FIXED_CENTS",
                  })
                }
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="PERCENTAGE">Porcentagem (%)</option>
                <option value="FIXED_CENTS">Valor Fixo (R$)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>
                {form.discountType === "PERCENTAGE" ? "Desconto (%)" : "Desconto (R$)"}
              </Label>
              <Input
                required
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Pedido mínimo (R$)</Label>
              <Input
                value={form.minOrderReais}
                onChange={(e) => setForm({ ...form, minOrderReais: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Limite global de usos</Label>
              <Input
                type="number"
                value={form.maxUses}
                onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Data de validade (opcional)</Label>
              <Input
                type="datetime-local"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Criar cupom</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {coupons.map((coupon) => (
          <Card key={coupon.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-black">{coupon.code}</span>
                  <Badge variant={coupon.isActive ? "default" : "secondary"}>
                    {coupon.isActive ? "Ativo" : "Inativo"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {coupon.discountType === "PERCENTAGE"
                    ? `${coupon.discountValue}% OFF`
                    : `${Money.fromCents(coupon.discountValue).formatBRL()} OFF`}{" "}
                  • Usos: {coupon.currentUses}/{coupon.maxUses ?? "∞"}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => toggleCoupon(coupon)}>
                {coupon.isActive ? "Desativar" : "Ativar"}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
