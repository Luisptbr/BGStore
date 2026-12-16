import type { AdminVariantInput } from "@core/application/ports/admin.ports";
import { CLOTHING_SIZES, type ClothingSizeValue } from "@core/application/ports/catalog.ports";
import { DomainError } from "@core/domain/errors/domain-error";

export type SizeStockGrid = Record<ClothingSizeValue, string>;

export interface ColorGroupDraft {
  id: string;
  colorName: string;
  colorHex: string;
  sizeStock: SizeStockGrid;
}

export interface ExistingVariantSummary {
  id: string;
  sku: string;
  size: ClothingSizeValue;
  colorName: string;
  colorHex: string;
  stockQuantity: number;
}

export const STREETWEAR_COLOR_PRESETS: Array<{ name: string; hex: string }> = [
  { name: "Preto", hex: "#111111" },
  { name: "Off-White", hex: "#EAE4D7" },
  { name: "Branco", hex: "#FAFAFA" },
  { name: "Chumbo", hex: "#3F3F46" },
  { name: "Vermelho", hex: "#B91C1C" },
  { name: "Verde Militar", hex: "#3F4F3A" },
];

export function createEmptySizeStockGrid(): SizeStockGrid {
  return {
    PP: "",
    P: "",
    M: "",
    G: "",
    GG: "",
    EGG: "",
    OVERSIZED: "",
  };
}

export function createColorGroupDraft(
  colorName = "Preto",
  colorHex = "#111111",
  id = `color-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
): ColorGroupDraft {
  return {
    id,
    colorName,
    colorHex,
    sizeStock: createEmptySizeStockGrid(),
  };
}

function normalizeColorCode(colorName: string): string {
  const normalized = colorName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 12);

  return normalized || "COR";
}

function normalizeSkuPrefix(rawPrefix: string): string {
  return rawPrefix
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
}

/**
 * Converte múltiplos blocos de cor × grade de tamanhos em variantes prontas para criação,
 * garantindo SKUs únicos por cor + tamanho (ex: CHB-RONIN-PRETO-M, CHB-RONIN-BRANCO-G).
 * Desenvolvedor: Luis "BG"
 */
export function buildVariantsFromColorGroups(input: {
  skuPrefix: string;
  colorGroups: ColorGroupDraft[];
}): AdminVariantInput[] {
  const cleanPrefix = normalizeSkuPrefix(input.skuPrefix);
  if (cleanPrefix.length < 2) {
    throw new DomainError(
      "Informe um SKU base válido com ao menos 2 caracteres.",
      "INVALID_SKU_PREFIX",
    );
  }

  if (input.colorGroups.length === 0) {
    throw new DomainError("Adicione ao menos uma cor para o produto.", "COLOR_REQUIRED");
  }

  const seenColors = new Set<string>();
  const variants: AdminVariantInput[] = [];
  const multipleColors = input.colorGroups.length > 1;

  for (const group of input.colorGroups) {
    const cleanColor = group.colorName.trim();
    if (cleanColor.length < 2) {
      throw new DomainError("Informe o nome de todas as cores adicionadas.", "INVALID_COLOR_NAME");
    }

    const colorKey = cleanColor.toLowerCase();
    if (seenColors.has(colorKey)) {
      throw new DomainError(
        `A cor "${cleanColor}" foi adicionada mais de uma vez.`,
        "DUPLICATE_COLOR",
      );
    }
    seenColors.add(colorKey);

    const colorSlug = normalizeColorCode(cleanColor);

    for (const size of CLOTHING_SIZES) {
      const rawValue = group.sizeStock[size]?.trim() ?? "";
      if (!rawValue) continue;

      const quantity = Number.parseInt(rawValue, 10);
      if (Number.isNaN(quantity) || quantity < 0) {
        throw new DomainError(
          `Quantidade inválida para ${cleanColor} / ${size}.`,
          "INVALID_SIZE_QUANTITY",
        );
      }

      if (quantity === 0) continue;

      const sku = multipleColors
        ? `${cleanPrefix}-${colorSlug}-${size}`
        : `${cleanPrefix}-${size}`;

      variants.push({
        sku,
        size,
        colorName: cleanColor,
        colorHex: group.colorHex,
        stockQuantity: quantity,
      });
    }
  }

  if (variants.length === 0) {
    throw new DomainError(
      "Informe a quantidade de pelo menos um tamanho em alguma das cores.",
      "VARIANTS_REQUIRED",
    );
  }

  return variants;
}

/**
 * Agrupa variantes já salvas no banco em blocos visuais por cor para o Modo Edição.
 */
export function groupExistingVariantsByColor(
  variants: ExistingVariantSummary[],
): ColorGroupDraft[] {
  if (variants.length === 0) {
    return [createColorGroupDraft("Preto", "#111111", "color-default")];
  }

  const map = new Map<string, ColorGroupDraft>();

  for (const variant of variants) {
    const key = variant.colorName.trim().toLowerCase();
    let group = map.get(key);
    if (!group) {
      group = createColorGroupDraft(variant.colorName, variant.colorHex, `existing-${key}`);
      map.set(key, group);
    }
    group.sizeStock[variant.size] = String(variant.stockQuantity);
  }

  return Array.from(map.values());
}

/**
 * Infere o prefixo base do SKU a partir das variantes já cadastradas (ex: "CHB-RONIN-PRETO-M" -> "CHB-RONIN").
 */
export function deriveSkuPrefixFromVariants(
  variants: ExistingVariantSummary[],
  fallbackSlug: string,
): string {
  const first = variants[0];
  if (!first) {
    return fallbackSlug.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24) || "CHB";
  }

  const upperSku = first.sku.toUpperCase();
  const colorSlug = normalizeColorCode(first.colorName);
  const fullSuffix = `-${colorSlug}-${first.size}`;
  if (upperSku.endsWith(fullSuffix)) {
    return upperSku.slice(0, -fullSuffix.length);
  }

  const sizeSuffix = `-${first.size}`;
  if (upperSku.endsWith(sizeSuffix)) {
    return upperSku.slice(0, -sizeSuffix.length);
  }

  return upperSku;
}

/**
 * Calcula o diff de múltiplas cores × tamanhos na edição de um produto:
 * - Combinações (cor + tamanho) existentes -> `variantStockUpdates`
 * - Novas cores ou novos tamanhos com quantidade > 0 -> `newVariants`
 */
export function buildVariantUpdateDiffFromColorGroups(input: {
  existingVariants: ExistingVariantSummary[];
  skuPrefix: string;
  colorGroups: ColorGroupDraft[];
}): {
  variantStockUpdates: Array<{ variantId: string; stockQuantity: number }>;
  newVariants: AdminVariantInput[];
} {
  const cleanPrefix = normalizeSkuPrefix(input.skuPrefix);
  const existingMap = new Map<string, ExistingVariantSummary>();
  const existingSkus = new Set<string>();

  for (const variant of input.existingVariants) {
    existingMap.set(`${variant.colorName.trim().toLowerCase()}::${variant.size}`, variant);
    existingSkus.add(variant.sku.toUpperCase());
  }

  const seenColors = new Set<string>();
  const variantStockUpdates: Array<{ variantId: string; stockQuantity: number }> = [];
  const newVariants: AdminVariantInput[] = [];

  for (const group of input.colorGroups) {
    const cleanColor = group.colorName.trim();
    if (cleanColor.length < 2) {
      throw new DomainError("Informe o nome de todas as cores.", "INVALID_COLOR_NAME");
    }

    const colorKey = cleanColor.toLowerCase();
    if (seenColors.has(colorKey)) {
      throw new DomainError(
        `A cor "${cleanColor}" foi adicionada mais de uma vez.`,
        "DUPLICATE_COLOR",
      );
    }
    seenColors.add(colorKey);

    const colorSlug = normalizeColorCode(cleanColor);

    for (const size of CLOTHING_SIZES) {
      const rawValue = group.sizeStock[size]?.trim() ?? "";
      const existing = existingMap.get(`${colorKey}::${size}`);

      if (existing) {
        const nextQuantity = rawValue === "" ? 0 : Number.parseInt(rawValue, 10);
        if (Number.isNaN(nextQuantity) || nextQuantity < 0) {
          throw new DomainError(
            `Quantidade inválida para ${cleanColor} / ${size}.`,
            "INVALID_SIZE_QUANTITY",
          );
        }
        variantStockUpdates.push({
          variantId: existing.id,
          stockQuantity: nextQuantity,
        });
      } else if (rawValue !== "") {
        const nextQuantity = Number.parseInt(rawValue, 10);
        if (Number.isNaN(nextQuantity) || nextQuantity < 0) {
          throw new DomainError(
            `Quantidade inválida para ${cleanColor} / ${size}.`,
            "INVALID_SIZE_QUANTITY",
          );
        }

        if (nextQuantity > 0) {
          if (cleanPrefix.length < 2) {
            throw new DomainError(
              "Informe um SKU base válido para adicionar novas variações.",
              "INVALID_SKU_PREFIX",
            );
          }

          let candidateSku = `${cleanPrefix}-${colorSlug}-${size}`;
          let counter = 2;
          while (existingSkus.has(candidateSku)) {
            candidateSku = `${cleanPrefix}-${colorSlug}-${size}-${counter}`;
            counter += 1;
          }
          existingSkus.add(candidateSku);

          newVariants.push({
            sku: candidateSku,
            size,
            colorName: cleanColor,
            colorHex: group.colorHex,
            stockQuantity: nextQuantity,
          });
        }
      }
    }
  }

  return { variantStockUpdates, newVariants };
}
