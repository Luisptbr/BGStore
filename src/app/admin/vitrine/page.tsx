"use client";

import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminBannerItem } from "@core/application/ports/admin.ports";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";

export default function AdminVitrinePage() {
  const [banners, setBanners] = useState<AdminBannerItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    slot: "HERO_PRIMARY" as "HERO_PRIMARY" | "SECONDARY_DROP" | "ANNOUNCEMENT_BAR",
    title: "",
    subtitle: "",
    ctaLabel: "Explorar Drop",
    ctaUrl: "/catalogo?drops=true",
    imageUrl: "",
  });

  const loadBanners = useCallback(async () => {
    const response = await fetch("/api/v1/admin/banners", { cache: "no-store" });
    if (response.ok) {
      const data = (await response.json()) as { banners: AdminBannerItem[] };
      setBanners(data.banners);
    }
  }, []);

  useEffect(() => {
    void loadBanners();
  }, [loadBanners]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const response = await fetch("/api/v1/admin/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        imagePublicId: `banner-${Date.now()}`,
        isActive: true,
      }),
    });

    const data = (await response.json()) as { error?: { message?: string } };
    if (response.ok) {
      setMessage("Banner publicado na vitrine!");
      setForm((prev) => ({ ...prev, title: "", subtitle: "", imageUrl: "" }));
      await loadBanners();
    } else {
      setError(data.error?.message ?? "Não foi possível salvar o banner.");
    }
  }

  async function toggleBanner(banner: AdminBannerItem) {
    await fetch(`/api/v1/admin/banners/${banner.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !banner.isActive }),
    });
    await loadBanners();
  }

  async function deleteBanner(bannerId: string) {
    await fetch(`/api/v1/admin/banners/${bannerId}`, { method: "DELETE" });
    await loadBanners();
  }

  return (
    <div className="space-y-6">
      {message && <Alert variant="success">{message}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-accent" />
            Personalizar Banner da Vitrine
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Posição</Label>
              <select
                value={form.slot}
                onChange={(e) =>
                  setForm({
                    ...form,
                    slot: e.target.value as
                      | "HERO_PRIMARY"
                      | "SECONDARY_DROP"
                      | "ANNOUNCEMENT_BAR",
                  })
                }
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="HERO_PRIMARY">Banner Principal (Hero)</option>
                <option value="SECONDARY_DROP">Destaque Drop Secundário</option>
                <option value="ANNOUNCEMENT_BAR">Barra de Aviso</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Título</Label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="DROP 02 — CYBER SHOGUN"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Subtítulo</Label>
              <Input
                value={form.subtitle}
                onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                placeholder="Peças numeradas com estampa fotorrealista..."
              />
            </div>
            <div className="space-y-1">
              <Label>Texto do Botão (CTA)</Label>
              <Input
                value={form.ctaLabel}
                onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>URL do Botão</Label>
              <Input
                value={form.ctaUrl}
                onChange={(e) => setForm({ ...form, ctaUrl: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>URL da Imagem (Cloudinary)</Label>
              <Input
                required
                type="url"
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="https://res.cloudinary.com/..."
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Salvar banner</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {banners.map((banner) => (
          <Card key={banner.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold uppercase">{banner.title}</p>
                  <Badge variant="secondary">{banner.slot}</Badge>
                  <Badge variant={banner.isActive ? "default" : "outline"}>
                    {banner.isActive ? "Ativo" : "Inativo"}
                  </Badge>
                </div>
                {banner.subtitle && (
                  <p className="mt-1 text-xs text-muted-foreground">{banner.subtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => toggleBanner(banner)}>
                  {banner.isActive ? "Desativar" : "Ativar"}
                </Button>
                <Button size="sm" variant="destructive" onClick={() => deleteBanner(banner.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
