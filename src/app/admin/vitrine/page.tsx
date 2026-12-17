"use client";

import { Plus, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { AdminBannerItem } from "@core/application/ports/admin.ports";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";
import { StoreImage } from "@presentation/components/ui/store-image";

export default function AdminVitrinePage() {
  const [banners, setBanners] = useState<AdminBannerItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState({
    slot: "HERO_PRIMARY" as "HERO_PRIMARY" | "SECONDARY_DROP" | "ANNOUNCEMENT_BAR",
    title: "",
    subtitle: "",
    ctaLabel: "Explorar Drop",
    ctaUrl: "/catalogo?drops=true",
    imageUrl: "",
    imagePublicId: "",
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

  async function handleBannerUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploading(true);
    setError(null);
    setMessage(null);

    try {
      const signRes = await fetch("/api/v1/admin/uploads/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folder: "chatuba/banners" }),
      });

      const signJson = (await signRes.json()) as {
        upload?: {
          uploadUrl: string;
          apiKey: string;
          timestamp: number;
          folder: string;
          signature: string;
          allowedFormats: string;
        };
        error?: { code?: string; message?: string };
      };

      if (signRes.ok && signJson.upload) {
        const cloudForm = new FormData();
        cloudForm.append("file", file);
        cloudForm.append("api_key", signJson.upload.apiKey);
        cloudForm.append("timestamp", String(signJson.upload.timestamp));
        cloudForm.append("folder", signJson.upload.folder);
        cloudForm.append("allowed_formats", signJson.upload.allowedFormats);
        cloudForm.append("signature", signJson.upload.signature);

        const cloudRes = await fetch(signJson.upload.uploadUrl, {
          method: "POST",
          body: cloudForm,
        });
        const cloudData = (await cloudRes.json()) as {
          secure_url?: string;
          public_id?: string;
          error?: { message?: string };
        };

        if (!cloudRes.ok || !cloudData.secure_url || !cloudData.public_id) {
          setError(cloudData.error?.message ?? "Não foi possível enviar o banner ao Cloudinary.");
          return;
        }

        setForm((prev) => ({
          ...prev,
          imageUrl: cloudData.secure_url ?? "",
          imagePublicId: cloudData.public_id ?? "",
        }));
        setMessage("Banner enviado com sucesso ao Cloudinary!");
        return;
      }

      if (signJson.error?.code !== "STORAGE_NOT_CONFIGURED") {
        setError(signJson.error?.message ?? "Não foi possível iniciar o upload do banner.");
        return;
      }

      const body = new FormData();
      body.append("target", "banners");
      body.append("files", file);

      const response = await fetch("/api/v1/admin/uploads/local", {
        method: "POST",
        body,
      });

      const data = (await response.json()) as {
        images?: Array<{ publicId: string; url: string; width: number; height: number }>;
        error?: { message?: string };
      };

      const uploaded = data.images?.[0];
      if (!response.ok || !uploaded) {
        setError(data.error?.message ?? "Não foi possível enviar a imagem do banner.");
        return;
      }

      setForm((prev) => ({
        ...prev,
        imageUrl: uploaded.url,
        imagePublicId: uploaded.publicId,
      }));
      setMessage(
        `Imagem padronizada automaticamente para ${uploaded.width}×${uploaded.height}px WebP HD!`,
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const response = await fetch("/api/v1/admin/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slot: form.slot,
        title: form.title,
        subtitle: form.subtitle,
        ctaLabel: form.ctaLabel,
        ctaUrl: form.ctaUrl,
        imageUrl: form.imageUrl,
        imagePublicId: form.imagePublicId || `banner-${Date.now()}`,
        isActive: true,
      }),
    });

    const data = (await response.json()) as { error?: { message?: string } };
    if (response.ok) {
      setMessage("Banner publicado na vitrine!");
      setForm((prev) => ({ ...prev, title: "", subtitle: "", imageUrl: "", imagePublicId: "" }));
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

            <div className="space-y-2 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Imagem do Banner (Envie do PC ou cole URL HTTPS)</Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={handleBannerUpload}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  {uploading ? "Padronizando HD..." : "Enviar do PC (1920×900 HD)"}
                </Button>
              </div>
              <Input
                required
                type="text"
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="/api/v1/uploads/banners/... ou https://res.cloudinary.com/..."
              />
              {form.imageUrl && (
                <div className="relative h-36 w-full overflow-hidden rounded-lg border border-border bg-zinc-950">
                  <StoreImage
                    src={form.imageUrl}
                    alt="Prévia do banner"
                    fill
                    sizes="100vw"
                    className="object-contain"
                  />
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <Button type="submit" disabled={uploading}>
                Salvar banner
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {banners.map((banner) => (
          <Card key={banner.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <div className="relative h-14 w-28 shrink-0 overflow-hidden rounded-md border border-border bg-zinc-950">
                  <StoreImage
                    src={banner.imageUrl}
                    alt={banner.title}
                    fill
                    sizes="112px"
                    className="object-cover"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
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
