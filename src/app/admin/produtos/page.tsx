"use client";

import { Pause, Play, Plus, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import type { AdminProductListItem } from "@core/application/ports/admin.ports";
import { CLOTHING_SIZES, type ClothingSizeValue } from "@core/application/ports/catalog.ports";
import { Money } from "@core/domain/value-objects/money";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";

export default function AdminProdutosPage() {
  const [products, setProducts] = useState<AdminProductListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    name: "",
    artistName: 'Luis "BG"',
    description: "",
    priceReais: "189.90",
    comparePriceReais: "",
    status: "ACTIVE" as "DRAFT" | "ACTIVE" | "PAUSED",
    isDrop: true,
    sku: "",
    size: "OVERSIZED" as ClothingSizeValue,
    colorName: "Preto",
    colorHex: "#111111",
    stockQuantity: "15",
    imageUrl: "",
    imagePublicId: "",
  });

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/admin/products", { cache: "no-store" });
      if (response.ok) {
        const data = (await response.json()) as { products: AdminProductListItem[] };
        setProducts(data.products);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  async function handleSignedUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);

    try {
      const signRes = await fetch("/api/v1/admin/uploads/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folder: "chatuba/products" }),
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
        error?: { message?: string };
      };

      if (!signRes.ok || !signJson.upload) {
        setError(signJson.error?.message ?? "Cloudinary não configurado para upload.");
        return;
      }

      const fd = new FormData();
      fd.append("file", file);
      fd.append("api_key", signJson.upload.apiKey);
      fd.append("timestamp", String(signJson.upload.timestamp));
      fd.append("folder", signJson.upload.folder);
      fd.append("allowed_formats", signJson.upload.allowedFormats);
      fd.append("signature", signJson.upload.signature);

      const uploadRes = await fetch(signJson.upload.uploadUrl, {
        method: "POST",
        body: fd,
      });

      const uploaded = (await uploadRes.json()) as { secure_url?: string; public_id?: string };
      if (uploadRes.ok && uploaded.secure_url && uploaded.public_id) {
        setForm((prev) => ({
          ...prev,
          imageUrl: uploaded.secure_url ?? "",
          imagePublicId: uploaded.public_id ?? "",
        }));
        setMessage("Imagem enviada ao Cloudinary com assinatura segura!");
      } else {
        setError("Falha ao enviar arquivo para o Cloudinary.");
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleCreateProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const basePriceCents = Math.round(Number(form.priceReais.replace(",", ".")) * 100);
    const compareAtPriceCents = form.comparePriceReais.trim()
      ? Math.round(Number(form.comparePriceReais.replace(",", ".")) * 100)
      : null;

    const response = await fetch("/api/v1/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        artistName: form.artistName || undefined,
        description: form.description,
        basePriceCents,
        compareAtPriceCents,
        status: form.status,
        isDrop: form.isDrop,
        isFeatured: true,
        variants: [
          {
            sku: form.sku,
            size: form.size,
            colorName: form.colorName,
            colorHex: form.colorHex,
            stockQuantity: Number.parseInt(form.stockQuantity, 10) || 0,
          },
        ],
        images: form.imageUrl
          ? [
              {
                publicId: form.imagePublicId || `manual-${Date.now()}`,
                url: form.imageUrl,
                altText: form.name,
                isPrimary: true,
              },
            ]
          : [],
      }),
    });

    const data = (await response.json()) as { error?: { message?: string } };
    if (response.ok) {
      setMessage("Produto criado e auditado com sucesso!");
      setForm((prev) => ({ ...prev, name: "", description: "", sku: "", imageUrl: "", imagePublicId: "" }));
      await loadProducts();
    } else {
      setError(data.error?.message ?? "Erro ao criar produto.");
    }
  }

  async function toggleStatus(product: AdminProductListItem) {
    const nextStatus = product.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    const response = await fetch(`/api/v1/admin/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (response.ok) {
      await loadProducts();
    }
  }

  async function deleteProduct(productId: string) {
    const response = await fetch(`/api/v1/admin/products/${productId}`, {
      method: "DELETE",
    });
    if (response.ok) {
      await loadProducts();
    }
  }

  return (
    <div className="space-y-6">
      {message && <Alert variant="success">{message}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-accent" />
            Novo Produto Streetwear
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateProduct} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Nome da Peça</Label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex: Camiseta Oversized Ronin 2099"
              />
            </div>
            <div className="space-y-1">
              <Label>Artista / Autor da Estampa</Label>
              <Input
                value={form.artistName}
                onChange={(e) => setForm({ ...form, artistName: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Descrição detalhada</Label>
              <Input
                required
                minLength={10}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Malha 100% algodão 240g/m², estampa DTG em alta definição..."
              />
            </div>
            <div className="space-y-1">
              <Label>Preço (R$)</Label>
              <Input
                required
                value={form.priceReais}
                onChange={(e) => setForm({ ...form, priceReais: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Preço &quot;De&quot; Promocional (opcional)</Label>
              <Input
                value={form.comparePriceReais}
                onChange={(e) => setForm({ ...form, comparePriceReais: e.target.value })}
                placeholder="249.90"
              />
            </div>
            <div className="space-y-1">
              <Label>SKU da Variante</Label>
              <Input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                placeholder="CHB-RONIN-OVS-BLK"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Tamanho</Label>
                <select
                  value={form.size}
                  onChange={(e) => setForm({ ...form, size: e.target.value as ClothingSizeValue })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
                >
                  {CLOTHING_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Estoque</Label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={form.stockQuantity}
                  onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Imagem (Upload Cloudinary assinado ou URL)</Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://res.cloudinary.com/..."
                  className="flex-1"
                />
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary px-3 text-xs font-bold uppercase">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? "Enviando..." : "Upload HD"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/avif"
                    className="hidden"
                    onChange={handleSignedUpload}
                  />
                </label>
              </div>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Publicar produto</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando catálogo administrativo...</p>
        ) : (
          products.map((product) => (
            <Card key={product.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold uppercase">{product.name}</p>
                    <Badge variant={product.status === "ACTIVE" ? "default" : "secondary"}>
                      {product.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {Money.fromCents(product.basePriceCents).formatBRL()} • {product.variants.length}{" "}
                    variante(s) • Estoque total:{" "}
                    {product.variants.reduce((acc, v) => acc + v.stockQuantity, 0)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => toggleStatus(product)}>
                    {product.status === "ACTIVE" ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pausar
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> Ativar
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => deleteProduct(product.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
