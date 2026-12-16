"use client";

import {
  ExternalLink,
  ImagePlus,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import type { AdminProductListItem } from "@core/application/ports/admin.ports";
import {
  CLOTHING_SIZES,
  type ClothingSizeValue,
  type CollectionSummary,
} from "@core/application/ports/catalog.ports";
import { DomainError } from "@core/domain/errors/domain-error";
import { Money } from "@core/domain/value-objects/money";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";
import {
  buildVariantsFromColorGroups,
  buildVariantUpdateDiffFromColorGroups,
  createColorGroupDraft,
  deriveSkuPrefixFromVariants,
  groupExistingVariantsByColor,
  STREETWEAR_COLOR_PRESETS,
  type ColorGroupDraft,
} from "@presentation/lib/admin-product-form";

interface DraftImageItem {
  publicId: string;
  url: string;
  altText: string;
  variantColor: string | null;
  isPrimary: boolean;
}

const INITIAL_FORM_STATE = {
  name: "",
  artistName: 'Luis "BG"',
  collectionId: "",
  fabricComposition: "100% Algodão Pesado 240g/m²",
  description: "",
  priceReais: "149,90",
  comparePriceReais: "",
  status: "ACTIVE" as "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED",
  isDrop: true,
  isFeatured: true,
  skuPrefix: "",
};

function formatCentsForInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export default function AdminProdutosPage() {
  const formCardRef = useRef<HTMLDivElement | null>(null);
  const [products, setProducts] = useState<AdminProductListItem[]>([]);
  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [editingProduct, setEditingProduct] = useState<AdminProductListItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState(INITIAL_FORM_STATE);
  const [colorGroups, setColorGroups] = useState<ColorGroupDraft[]>(() => [
    createColorGroupDraft("Preto", "#111111", "initial-preto"),
  ]);
  const [draftImages, setDraftImages] = useState<DraftImageItem[]>([]);
  const [manualImageUrl, setManualImageUrl] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, colRes] = await Promise.all([
        fetch("/api/v1/admin/products", { cache: "no-store" }),
        fetch("/api/v1/catalog/collections", { cache: "no-store" }),
      ]);

      if (prodRes.ok) {
        const data = (await prodRes.json()) as { products: AdminProductListItem[] };
        setProducts(data.products);
      }

      if (colRes.ok) {
        const data = (await colRes.json()) as { collections: CollectionSummary[] };
        setCollections(data.collections);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const inventorySummary = useMemo(() => {
    let activeVariants = 0;
    let totalUnits = 0;

    for (const group of colorGroups) {
      for (const size of CLOTHING_SIZES) {
        const qty = Number.parseInt(group.sizeStock[size] || "0", 10);
        if (!Number.isNaN(qty) && qty > 0) {
          activeVariants += 1;
          totalUnits += qty;
        }
      }
    }

    return {
      colorsCount: colorGroups.length,
      activeVariants,
      totalUnits,
    };
  }, [colorGroups]);

  function resetFormToCreateMode() {
    setEditingProduct(null);
    setForm(INITIAL_FORM_STATE);
    setColorGroups([createColorGroupDraft("Preto", "#111111")]);
    setDraftImages([]);
    setManualImageUrl("");
    setError(null);
  }

  function startEditingProduct(product: AdminProductListItem) {
    setError(null);
    setMessage(null);
    setEditingProduct(product);

    setForm({
      name: product.name,
      artistName: product.artistName ?? "",
      collectionId: product.collectionId ?? "",
      fabricComposition: product.fabricComposition ?? "",
      description: product.description,
      priceReais: formatCentsForInput(product.basePriceCents),
      comparePriceReais: product.compareAtPriceCents
        ? formatCentsForInput(product.compareAtPriceCents)
        : "",
      status: product.status,
      isDrop: product.isDrop,
      isFeatured: product.isFeatured,
      skuPrefix: deriveSkuPrefixFromVariants(product.variants, product.slug),
    });

    setColorGroups(groupExistingVariantsByColor(product.variants));
    setDraftImages(
      product.images.map((img) => ({
        publicId: img.publicId,
        url: img.url,
        altText: img.altText,
        variantColor: img.variantColor,
        isPrimary: img.isPrimary,
      })),
    );

    formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function addColorGroup(presetName = "", presetHex = "#FAFAFA") {
    if (
      presetName &&
      colorGroups.some((g) => g.colorName.trim().toLowerCase() === presetName.toLowerCase())
    ) {
      return;
    }

    setColorGroups((prev) => [
      ...prev,
      createColorGroupDraft(presetName || `Cor ${prev.length + 1}`, presetHex),
    ]);
  }

  function removeColorGroup(groupId: string) {
    setColorGroups((prev) => (prev.length <= 1 ? prev : prev.filter((g) => g.id !== groupId)));
  }

  function updateColorField(
    groupId: string,
    field: "colorName" | "colorHex",
    value: string,
  ) {
    setColorGroups((prev) =>
      prev.map((group) => (group.id === groupId ? { ...group, [field]: value } : group)),
    );
  }

  function updateColorSizeQuantity(groupId: string, size: ClothingSizeValue, value: string) {
    const cleanDigits = value.replace(/\D/g, "").slice(0, 5);
    setColorGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              sizeStock: { ...group.sizeStock, [size]: cleanDigits },
            }
          : group,
      ),
    );
  }

  async function uploadMultipleFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    setError(null);
    setMessage(null);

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
        error?: { code?: string; message?: string };
      };

      const newlyUploaded: DraftImageItem[] = [];

      if (signRes.ok && signJson.upload) {
        for (const file of files) {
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
          const uploaded = (await uploadRes.json()) as {
            secure_url?: string;
            public_id?: string;
          };

          if (uploadRes.ok && uploaded.secure_url && uploaded.public_id) {
            newlyUploaded.push({
              publicId: uploaded.public_id,
              url: uploaded.secure_url,
              altText: form.name.trim() || file.name.replace(/\.[^.]+$/, ""),
              variantColor: null,
              isPrimary: false,
            });
          }
        }
      } else if (signJson.error?.code === "STORAGE_NOT_CONFIGURED") {
        const fd = new FormData();
        for (const file of files) {
          fd.append("files", file);
        }

        const localRes = await fetch("/api/v1/admin/uploads/local", {
          method: "POST",
          body: fd,
        });

        const localJson = (await localRes.json()) as {
          images?: Array<{ publicId: string; url: string; originalName: string }>;
          error?: { message?: string };
        };

        if (!localRes.ok || !localJson.images) {
          setError(localJson.error?.message ?? "Não foi possível enviar as imagens.");
          return;
        }

        for (const item of localJson.images) {
          newlyUploaded.push({
            publicId: item.publicId,
            url: item.url,
            altText: form.name.trim() || item.originalName.replace(/\.[^.]+$/, ""),
            variantColor: null,
            isPrimary: false,
          });
        }
      } else {
        setError(signJson.error?.message ?? "Erro ao autorizar upload das imagens.");
        return;
      }

      if (newlyUploaded.length > 0) {
        setDraftImages((prev) => {
          const merged = [...prev, ...newlyUploaded];
          if (!merged.some((img) => img.isPrimary) && merged[0]) {
            merged[0] = { ...merged[0], isPrimary: true };
          }
          return merged;
        });
        setMessage(
          `${newlyUploaded.length} ${newlyUploaded.length === 1 ? "foto adicionada" : "fotos adicionadas"} com sucesso!`,
        );
      }
    } catch {
      setError("Falha de rede durante o envio das imagens.");
    } finally {
      setUploading(false);
    }
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) {
      void uploadMultipleFiles(event.target.files);
      event.target.value = "";
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void uploadMultipleFiles(event.dataTransfer.files);
    }
  }

  function handleAddManualUrl() {
    const cleanUrl = manualImageUrl.trim();
    if (!cleanUrl) return;
    if (!cleanUrl.startsWith("https://")) {
      setError("Informe uma URL HTTPS válida para adicionar imagem por link.");
      return;
    }

    setError(null);
    setDraftImages((prev) => [
      ...prev,
      {
        publicId: `url-${Date.now()}-${prev.length}`,
        url: cleanUrl,
        altText: form.name.trim() || "Foto do produto",
        variantColor: null,
        isPrimary: prev.length === 0,
      },
    ]);
    setManualImageUrl("");
  }

  function setPrimaryImage(index: number) {
    setDraftImages((prev) =>
      prev.map((img, i) => ({
        ...img,
        isPrimary: i === index,
      })),
    );
  }

  function setImageColor(index: number, colorName: string) {
    setDraftImages((prev) =>
      prev.map((img, i) => ({
        ...img,
        variantColor: i === index ? colorName || null : img.variantColor,
      })),
    );
  }

  function removeDraftImage(index: number) {
    setDraftImages((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length > 0 && !next.some((img) => img.isPrimary) && next[0]) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const basePriceCents = Math.round(Number(form.priceReais.replace(",", ".")) * 100);
    const compareAtPriceCents = form.comparePriceReais.trim()
      ? Math.round(Number(form.comparePriceReais.replace(",", ".")) * 100)
      : null;

    if (Number.isNaN(basePriceCents) || basePriceCents <= 0) {
      setError("Informe um preço de venda válido (ex: 149,90).");
      return;
    }

    const mappedImages = draftImages.map((img, idx) => ({
      publicId: img.publicId,
      url: img.url,
      altText: img.altText || form.name,
      variantColor: img.variantColor,
      isPrimary: img.isPrimary,
      displayOrder: idx,
    }));

    setSubmitting(true);
    try {
      if (editingProduct) {
        let diff;
        try {
          diff = buildVariantUpdateDiffFromColorGroups({
            existingVariants: editingProduct.variants,
            skuPrefix: form.skuPrefix,
            colorGroups,
          });
        } catch (err) {
          setError(err instanceof DomainError ? err.message : "Erro na grade de cores/tamanhos.");
          return;
        }

        const response = await fetch(`/api/v1/admin/products/${editingProduct.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            artistName: form.artistName.trim() || null,
            collectionId: form.collectionId || null,
            fabricComposition: form.fabricComposition.trim() || null,
            description: form.description,
            basePriceCents,
            compareAtPriceCents,
            status: form.status,
            isDrop: form.isDrop,
            isFeatured: form.isFeatured,
            variantStockUpdates: diff.variantStockUpdates,
            newVariants: diff.newVariants,
            images: mappedImages,
          }),
        });

        const data = (await response.json()) as { error?: { message?: string } };
        if (response.ok) {
          const updatedName = form.name;
          resetFormToCreateMode();
          setMessage(`Produto "${updatedName}" atualizado com sucesso!`);
          await loadData();
        } else {
          setError(data.error?.message ?? "Não foi possível salvar as alterações.");
        }
        return;
      }

      let variants;
      try {
        variants = buildVariantsFromColorGroups({
          skuPrefix: form.skuPrefix,
          colorGroups,
        });
      } catch (err) {
        setError(err instanceof DomainError ? err.message : "Erro na grade de cores/tamanhos.");
        return;
      }

      const response = await fetch("/api/v1/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          artistName: form.artistName.trim() || undefined,
          collectionId: form.collectionId || null,
          fabricComposition: form.fabricComposition.trim() || undefined,
          description: form.description,
          basePriceCents,
          compareAtPriceCents,
          status: form.status === "ARCHIVED" ? "PAUSED" : form.status,
          isDrop: form.isDrop,
          isFeatured: form.isFeatured,
          variants,
          images: mappedImages,
        }),
      });

      const data = (await response.json()) as { error?: { message?: string } };
      if (response.ok) {
        const createdName = form.name;
        const colorsCount = colorGroups.length;
        resetFormToCreateMode();
        setMessage(
          `Produto "${createdName}" publicado com ${colorsCount} cor(es), ${variants.length} variação(ões) e ${mappedImages.length} foto(s)!`,
        );
        await loadData();
      } else {
        setError(data.error?.message ?? "Erro ao publicar produto.");
      }
    } finally {
      setSubmitting(false);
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
      await loadData();
    }
  }

  async function deleteProduct(productId: string) {
    if (editingProduct?.id === productId) {
      resetFormToCreateMode();
    }
    const response = await fetch(`/api/v1/admin/products/${productId}`, {
      method: "DELETE",
    });
    if (response.ok) {
      await loadData();
    }
  }

  const availableColorNames = useMemo(
    () => colorGroups.map((g) => g.colorName.trim()).filter(Boolean),
    [colorGroups],
  );

  return (
    <div className="space-y-6">
      {message && <Alert variant="success">{message}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}

      <div ref={formCardRef}>
        <Card className={editingProduct ? "border-accent/70 ring-1 ring-accent/30" : undefined}>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              {editingProduct ? (
                <>
                  <Pencil className="h-4 w-4 text-accent" />
                  Editando: {editingProduct.name}
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 text-accent" />
                  Novo Produto Streetwear
                </>
              )}
            </CardTitle>

            {editingProduct && (
              <Button type="button" size="sm" variant="outline" onClick={resetFormToCreateMode}>
                <X className="h-3.5 w-3.5" />
                Cancelar edição
              </Button>
            )}
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Dados principais */}
              <div className="grid gap-3 sm:grid-cols-2">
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

                <div className="space-y-1">
                  <Label>Coleção</Label>
                  <select
                    value={form.collectionId}
                    onChange={(e) => setForm({ ...form, collectionId: e.target.value })}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                  >
                    <option value="">Sem coleção específica</option>
                    {collections.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label>Composição / Tecido</Label>
                  <Input
                    value={form.fabricComposition}
                    onChange={(e) => setForm({ ...form, fabricComposition: e.target.value })}
                    placeholder="100% Algodão 240g/m²"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label>Descrição detalhada</Label>
                  <Input
                    required
                    minLength={10}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Descreva a estampa, modelagem oversized, gramatura da malha..."
                  />
                </div>

                <div className="space-y-1">
                  <Label>Preço de Venda (R$)</Label>
                  <Input
                    required
                    value={form.priceReais}
                    onChange={(e) => setForm({ ...form, priceReais: e.target.value })}
                    placeholder="149,90"
                  />
                </div>

                <div className="space-y-1">
                  <Label>Preço &quot;De&quot; Promocional (opcional)</Label>
                  <Input
                    value={form.comparePriceReais}
                    onChange={(e) => setForm({ ...form, comparePriceReais: e.target.value })}
                    placeholder="219,99"
                  />
                </div>

                <div className="space-y-1">
                  <Label>SKU Base do Produto</Label>
                  <Input
                    required
                    value={form.skuPrefix}
                    onChange={(e) => setForm({ ...form, skuPrefix: e.target.value.toUpperCase() })}
                    placeholder="Ex: CHB-RONIN (gera -COR-TAMANHO automaticamente)"
                  />
                </div>

                {editingProduct && (
                  <div className="space-y-1">
                    <Label>Status na Vitrine</Label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          status: e.target.value as "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED",
                        })
                      }
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                    >
                      <option value="ACTIVE">Ativo (visível na loja)</option>
                      <option value="PAUSED">Pausado (oculto na loja)</option>
                      <option value="DRAFT">Rascunho</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Cores, Tamanhos e Estoque no mesmo anúncio */}
              <div className="space-y-4 rounded-xl border border-border bg-background/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-foreground">
                      <Palette className="h-4 w-4 text-accent" />
                      Cores, Tamanhos &amp; Estoque (no mesmo anúncio)
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Adicione quantas cores a peça tiver e informe o estoque de cada tamanho por
                      cor.
                    </p>
                  </div>
                  <Badge variant={inventorySummary.activeVariants > 0 ? "default" : "secondary"}>
                    {inventorySummary.colorsCount} cor(es) • {inventorySummary.activeVariants}{" "}
                    variação(ões) • {inventorySummary.totalUnits} peça(s)
                  </Badge>
                </div>

                {/* Atalhos rápidos de cores */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Adicionar cor rápida:
                  </span>
                  {STREETWEAR_COLOR_PRESETS.map((preset) => {
                    const alreadyAdded = colorGroups.some(
                      (g) => g.colorName.trim().toLowerCase() === preset.name.toLowerCase(),
                    );
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => addColorGroup(preset.name, preset.hex)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          alreadyAdded
                            ? "cursor-not-allowed border-border/50 text-muted-foreground/40"
                            : "border-border bg-card text-foreground hover:border-accent"
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/25"
                          style={{ backgroundColor: preset.hex }}
                        />
                        + {preset.name}
                      </button>
                    );
                  })}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => addColorGroup("", "#4F46E5")}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Outra cor
                  </Button>
                </div>

                {/* Blocos por cor */}
                <div className="space-y-3">
                  {colorGroups.map((group, groupIndex) => (
                    <div
                      key={group.id}
                      className="space-y-3 rounded-xl border border-border bg-card/80 p-3.5"
                    >
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div className="flex flex-1 flex-wrap items-end gap-2">
                          <div className="min-w-[180px] flex-1 space-y-1">
                            <Label>Cor #{groupIndex + 1}</Label>
                            <Input
                              required
                              value={group.colorName}
                              onChange={(e) =>
                                updateColorField(group.id, "colorName", e.target.value)
                              }
                              placeholder="Ex: Preto, Off-White, Branco..."
                            />
                          </div>
                          <div className="w-14 space-y-1">
                            <Label>Hex</Label>
                            <input
                              type="color"
                              aria-label={`Cor hexadecimal ${group.colorName}`}
                              value={group.colorHex}
                              onChange={(e) =>
                                updateColorField(group.id, "colorHex", e.target.value)
                              }
                              className="h-10 w-full cursor-pointer rounded-md border border-input bg-background p-1"
                            />
                          </div>
                        </div>

                        {colorGroups.length > 1 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => removeColorGroup(group.id)}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <X className="h-4 w-4" />
                            Remover cor
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                        {CLOTHING_SIZES.map((size) => {
                          const qty = Number.parseInt(group.sizeStock[size] || "0", 10);
                          const active = !Number.isNaN(qty) && qty > 0;
                          return (
                            <div
                              key={`${group.id}-${size}`}
                              className={`rounded-lg border p-2 transition-colors ${
                                active ? "border-accent bg-accent/10" : "border-border bg-background"
                              }`}
                            >
                              <label
                                htmlFor={`size-${group.id}-${size}`}
                                className="block text-center text-[11px] font-black uppercase tracking-wider text-foreground"
                              >
                                {size}
                              </label>
                              <Input
                                id={`size-${group.id}-${size}`}
                                inputMode="numeric"
                                placeholder="0"
                                value={group.sizeStock[size]}
                                onChange={(e) =>
                                  updateColorSizeQuantity(group.id, size, e.target.value)
                                }
                                className="mt-1 h-8 text-center text-xs font-bold"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Upload Múltiplo de Fotos */}
              <div className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-foreground">
                      Fotos do Produto (selecione todas de uma só vez)
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Aceita JPG, PNG, WebP ou AVIF até 8 MB. Você pode vincular cada foto a uma cor
                      ou deixar para todas.
                    </p>
                  </div>
                  <Badge variant="secondary">{draftImages.length} foto(s)</Badge>
                </div>

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
                    isDragging
                      ? "border-accent bg-accent/10"
                      : "border-border hover:border-accent/60 hover:bg-secondary/30"
                  }`}
                >
                  <ImagePlus className="h-7 w-7 text-accent" />
                  <p className="mt-2 text-xs font-bold uppercase tracking-wider text-foreground">
                    {uploading
                      ? "Enviando fotos..."
                      : "Clique para selecionar várias fotos ou arraste aqui"}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Marque várias fotos juntas no explorador de arquivos (Ctrl / Shift)
                  </p>
                  <input
                    type="file"
                    multiple
                    disabled={uploading}
                    accept="image/png,image/jpeg,image/webp,image/avif"
                    className="hidden"
                    onChange={handleFileInputChange}
                  />
                </label>

                {draftImages.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                    {draftImages.map((img, idx) => (
                      <div
                        key={`${img.publicId}-${idx}`}
                        className={`group flex flex-col overflow-hidden rounded-lg border bg-zinc-950 ${
                          img.isPrimary ? "border-accent ring-2 ring-accent/40" : "border-border"
                        }`}
                      >
                        <div className="relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.url}
                            alt={img.altText}
                            className="aspect-[4/5] w-full object-cover"
                          />

                          <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent p-1.5">
                            <button
                              type="button"
                              onClick={() => setPrimaryImage(idx)}
                              title="Definir como capa"
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                img.isPrimary
                                  ? "bg-accent text-accent-foreground"
                                  : "bg-black/60 text-zinc-200 hover:bg-accent"
                              }`}
                            >
                              <Star className="h-3 w-3" />
                              {img.isPrimary ? "Capa" : "Capa"}
                            </button>

                            <button
                              type="button"
                              aria-label="Remover foto"
                              onClick={() => removeDraftImage(idx)}
                              className="rounded bg-black/70 p-1 text-zinc-200 hover:bg-destructive"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {availableColorNames.length > 1 && (
                          <div className="border-t border-border bg-card p-1.5">
                            <select
                              aria-label="Cor da foto"
                              value={img.variantColor ?? ""}
                              onChange={(e) => setImageColor(idx, e.target.value)}
                              className="h-7 w-full rounded border border-input bg-background px-1.5 text-[11px] text-foreground"
                            >
                              <option value="">Todas as cores</option>
                              {availableColorNames.map((colorName) => (
                                <option key={colorName} value={colorName}>
                                  Cor: {colorName}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <Input
                    value={manualImageUrl}
                    onChange={(e) => setManualImageUrl(e.target.value)}
                    placeholder="Ou cole uma URL HTTPS externa (opcional)"
                  />
                  <Button type="button" variant="secondary" onClick={handleAddManualUrl}>
                    Adicionar URL
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-xs font-semibold">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isDrop}
                    onChange={(e) => setForm({ ...form, isDrop: e.target.checked })}
                    className="h-4 w-4 accent-accent"
                  />
                  Marcar como Drop Limitado
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="h-4 w-4 accent-accent"
                  />
                  Destacar na Home
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" size="lg" disabled={submitting || uploading}>
                  {submitting
                    ? "Salvando..."
                    : editingProduct
                      ? "Salvar alterações"
                      : "Publicar produto na loja"}
                </Button>

                {editingProduct && (
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    onClick={resetFormToCreateMode}
                  >
                    Cancelar
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Produtos Cadastrados */}
      <div className="space-y-3">
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando catálogo administrativo...</p>
        ) : (
          products.map((product) => {
            const uniqueColors = Array.from(
              new Map(product.variants.map((v) => [v.colorName, v.colorHex])).entries(),
            );

            return (
              <Card
                key={product.id}
                className={editingProduct?.id === product.id ? "border-accent" : undefined}
              >
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-14 shrink-0 overflow-hidden rounded-md border border-border bg-zinc-950">
                      {product.primaryImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.primaryImageUrl}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold uppercase">{product.name}</p>
                        <Badge variant={product.status === "ACTIVE" ? "default" : "secondary"}>
                          {product.status}
                        </Badge>
                        {product.collectionName && (
                          <Badge variant="outline">{product.collectionName}</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {Money.fromCents(product.basePriceCents).formatBRL()} •{" "}
                        {uniqueColors.length} cor(es) • {product.images.length} foto(s) • Estoque
                        total:{" "}
                        <strong className="text-foreground">
                          {product.variants.reduce((acc, v) => acc + v.stockQuantity, 0)}
                        </strong>
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {uniqueColors.map(([colorName, hex]) => (
                          <span
                            key={colorName}
                            className="inline-flex items-center gap-1 rounded border border-border bg-secondary/50 px-1.5 py-0.5 text-[10px] font-bold text-foreground"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                            {colorName}
                          </span>
                        ))}
                        {product.variants.map((variant) => (
                          <span
                            key={variant.id}
                            className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground"
                          >
                            {variant.colorName}/{variant.size}: {variant.stockQuantity}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => startEditingProduct(product)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Link
                      href={`/produto/${product.slug}`}
                      target="_blank"
                      className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-semibold hover:bg-secondary"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Ver
                    </Link>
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
            );
          })
        )}
      </div>
    </div>
  );
}
