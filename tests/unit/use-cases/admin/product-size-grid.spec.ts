import { describe, expect, it } from "vitest";
import { DomainError } from "@core/domain/errors/domain-error";
import {
  buildVariantsFromColorGroups,
  buildVariantUpdateDiffFromColorGroups,
  createColorGroupDraft,
  createEmptySizeStockGrid,
  deriveSkuPrefixFromVariants,
  groupExistingVariantsByColor,
} from "@presentation/lib/admin-product-form";

describe("Grade de Múltiplas Cores × Tamanhos no Admin", () => {
  it("deve gerar variantes para múltiplas cores e tamanhos com SKUs únicos", () => {
    const preto = createColorGroupDraft("Preto", "#111111", "c1");
    preto.sizeStock = { ...createEmptySizeStockGrid(), P: "3", M: "5", G: "10", OVERSIZED: "3" };

    const branco = createColorGroupDraft("Off-White", "#EAE4D7", "c2");
    branco.sizeStock = { ...createEmptySizeStockGrid(), M: "4", GG: "2" };

    const variants = buildVariantsFromColorGroups({
      skuPrefix: "CHB-RONIN",
      colorGroups: [preto, branco],
    });

    expect(variants).toHaveLength(6);
    expect(variants[0]).toEqual({
      sku: "CHB-RONIN-PRETO-P",
      size: "P",
      colorName: "Preto",
      colorHex: "#111111",
      stockQuantity: 3,
    });
    expect(variants[4]).toEqual({
      sku: "CHB-RONIN-OFFWHITE-M",
      size: "M",
      colorName: "Off-White",
      colorHex: "#EAE4D7",
      stockQuantity: 4,
    });
  });

  it("deve rejeitar cores duplicadas ou grade totalmente vazia", () => {
    const c1 = createColorGroupDraft("Preto", "#111111", "c1");
    c1.sizeStock.M = "5";
    const c2 = createColorGroupDraft("preto", "#000000", "c2");
    c2.sizeStock.G = "2";

    expect(() =>
      buildVariantsFromColorGroups({ skuPrefix: "CHB-TESTE", colorGroups: [c1, c2] }),
    ).toThrow(DomainError);

    expect(() =>
      buildVariantsFromColorGroups({
        skuPrefix: "CHB-TESTE",
        colorGroups: [createColorGroupDraft("Preto", "#111111", "empty")],
      }),
    ).toThrow(DomainError);
  });

  it("deve agrupar cores existentes e gerar diff ao editar estoque e adicionar nova cor", () => {
    const existing = [
      {
        id: "v-p",
        sku: "CHB-RONIN-PRETO-P",
        size: "P" as const,
        colorName: "Preto",
        colorHex: "#111111",
        stockQuantity: 3,
      },
      {
        id: "v-m",
        sku: "CHB-RONIN-PRETO-M",
        size: "M" as const,
        colorName: "Preto",
        colorHex: "#111111",
        stockQuantity: 5,
      },
    ];

    expect(deriveSkuPrefixFromVariants(existing, "ronin")).toBe("CHB-RONIN");

    const grouped = groupExistingVariantsByColor(existing);
    expect(grouped).toHaveLength(1);
    expect(grouped[0]?.sizeStock.P).toBe("3");

    // Altera estoque do Preto e adiciona nova cor Branco
    grouped[0]!.sizeStock.P = "0";
    grouped[0]!.sizeStock.M = "12";
    const novaCor = createColorGroupDraft("Branco", "#FAFAFA", "c-branco");
    novaCor.sizeStock.OVERSIZED = "4";

    const diff = buildVariantUpdateDiffFromColorGroups({
      existingVariants: existing,
      skuPrefix: "CHB-RONIN",
      colorGroups: [...grouped, novaCor],
    });

    expect(diff.variantStockUpdates).toEqual([
      { variantId: "v-p", stockQuantity: 0 },
      { variantId: "v-m", stockQuantity: 12 },
    ]);
    expect(diff.newVariants).toEqual([
      {
        sku: "CHB-RONIN-BRANCO-OVERSIZED",
        size: "OVERSIZED",
        colorName: "Branco",
        colorHex: "#FAFAFA",
        stockQuantity: 4,
      },
    ]);
  });
});
