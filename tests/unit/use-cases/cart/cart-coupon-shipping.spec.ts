import { describe, expect, it, vi } from "vitest";
import type {
  CartVariantSnapshot,
  CartView,
  CouponRecord,
  ICartRepository,
  ICouponRepository,
} from "@core/application/ports/cart.ports";
import { CartUseCases } from "@core/application/use-cases/cart/cart.use-cases";
import {
  calculateCouponDiscountCents,
  ValidateCouponUseCase,
} from "@core/application/use-cases/coupons/validate-coupon.use-case";
import {
  CalculateShippingUseCase,
  normalizeBrazilianZip,
} from "@core/application/use-cases/shipping/calculate-shipping.use-case";
import { TurnstileRequiredError } from "@core/domain/errors/auth-errors";
import { DomainError } from "@core/domain/errors/domain-error";
import { InMemoryRateLimiter } from "@infra/security/rate-limiter";
import { MelhorEnvioShippingProvider } from "@infra/shipping/melhor-envio.provider";
import { FakeTurnstileVerifier } from "@tests/fakes/auth.fakes";

class InMemoryCartRepo implements ICartRepository {
  public readonly variants = new Map<string, CartVariantSnapshot>();
  private readonly itemsByCart = new Map<string, Map<string, number>>();
  private readonly cartIdByOwner = new Map<string, string>();

  public async findByUserId(userId: string): Promise<CartView | null> {
    const id = this.cartIdByOwner.get(`user:${userId}`);
    return id ? this.buildView(id) : null;
  }

  public async findByGuestTokenHash(hash: string): Promise<CartView | null> {
    const id = this.cartIdByOwner.get(`guest:${hash}`);
    return id ? this.buildView(id) : null;
  }

  public async getOrCreateForUser(userId: string): Promise<string> {
    const key = `user:${userId}`;
    const existing = this.cartIdByOwner.get(key) ?? `cart-${key}`;
    this.cartIdByOwner.set(key, existing);
    return existing;
  }

  public async getOrCreateForGuest(hash: string): Promise<string> {
    const key = `guest:${hash}`;
    const existing = this.cartIdByOwner.get(key) ?? `cart-${key}`;
    this.cartIdByOwner.set(key, existing);
    return existing;
  }

  public async findVariantSnapshot(variantId: string): Promise<CartVariantSnapshot | null> {
    return this.variants.get(variantId) ?? null;
  }

  public async upsertItem(cartId: string, variantId: string, quantity: number): Promise<void> {
    const map = this.itemsByCart.get(cartId) ?? new Map<string, number>();
    map.set(variantId, quantity);
    this.itemsByCart.set(cartId, map);
  }

  public async removeItem(cartId: string, variantId: string): Promise<void> {
    this.itemsByCart.get(cartId)?.delete(variantId);
  }

  public async clearCart(cartId: string): Promise<void> {
    this.itemsByCart.delete(cartId);
  }

  public async mergeGuestCartIntoUserCart(): Promise<void> {
    // Coberto na integração Prisma
  }

  private buildView(cartId: string): CartView {
    const map = this.itemsByCart.get(cartId) ?? new Map<string, number>();
    const items = [];
    let subtotalCents = 0;
    let totalItems = 0;

    for (const [variantId, quantity] of map.entries()) {
      const v = this.variants.get(variantId);
      if (!v) continue;
      const lineTotalCents = v.unitPriceCents * quantity;
      subtotalCents += lineTotalCents;
      totalItems += quantity;
      items.push({
        variantId,
        productId: v.productId,
        productName: v.productName,
        productSlug: v.productSlug,
        sku: v.sku,
        size: v.size,
        colorName: v.colorName,
        imageUrl: v.imageUrl,
        unitPriceCents: v.unitPriceCents,
        quantity,
        lineTotalCents,
        availableStock: Math.max(0, v.stockQuantity - v.reservedQuantity),
        weightGrams: v.weightGrams,
        widthCm: v.widthCm,
        heightCm: v.heightCm,
        lengthCm: v.lengthCm,
      });
    }

    return { id: cartId, items, subtotalCents, totalItems };
  }
}

describe("CartUseCases", () => {
  it("deve validar estoque disponível real (descontando reservas) ao adicionar e atualizar itens", async () => {
    const repo = new InMemoryCartRepo();
    repo.variants.set("var-1", {
      variantId: "var-1",
      productId: "prod-1",
      productName: "Oversized Akira",
      productSlug: "oversized-akira",
      productIsActive: true,
      variantIsActive: true,
      sku: "CHB-AKI-G",
      size: "G",
      colorName: "Preto",
      unitPriceCents: 18990,
      stockQuantity: 5,
      reservedQuantity: 3, // Apenas 2 realmente disponíveis
      imageUrl: null,
      weightGrams: 400,
      widthCm: 25,
      heightCm: 5,
      lengthCm: 30,
    });

    const cartUseCases = new CartUseCases(repo);
    const actor = { guestTokenHash: "guest-hash-1" };

    const afterAdd = await cartUseCases.addItem(actor, "var-1", 2);
    expect(afterAdd.totalItems).toBe(2);
    expect(afterAdd.subtotalCents).toBe(37980);

    // Tentar adicionar mais 1 unidade ultrapassa o estoque disponível (2)
    await expect(cartUseCases.addItem(actor, "var-1", 1)).rejects.toThrow(DomainError);

    // Atualizar quantidade para 0 remove o item
    const afterZero = await cartUseCases.updateItemQuantity(actor, "var-1", 0);
    expect(afterZero.items).toHaveLength(0);
  });
});

describe("ValidateCouponUseCase (Anti-Abuso + Regras de Desconto)", () => {
  const sampleCoupon: CouponRecord = {
    id: "cp-1",
    code: "BEMVINDO10",
    description: "10% OFF com teto de R$ 50",
    discountType: "PERCENTAGE",
    discountValue: 10,
    minOrderCents: 15000,
    maxDiscountCents: 5000,
    maxUses: 100,
    maxUsesPerUser: 1,
    currentUses: 10,
    startsAt: null,
    expiresAt: new Date("2027-01-01T00:00:00Z"),
    isActive: true,
  };

  it("deve calcular desconto respeitando teto percentual e valor fixo sem negativar", () => {
    expect(calculateCouponDiscountCents(sampleCoupon, 80000)).toBe(5000);
    expect(
      calculateCouponDiscountCents(
        { ...sampleCoupon, discountType: "FIXED_CENTS", discountValue: 50000 },
        18000,
      ),
    ).toBe(18000);
  });

  it("deve exigir Cloudflare Turnstile após 3 tentativas de cupom inválido no mesmo IP", async () => {
    const couponRepo: ICouponRepository = {
      findByCode: vi.fn(async (code: string) => (code === "BEMVINDO10" ? sampleCoupon : null)),
      countUserRedemptions: vi.fn(async () => 0),
    };

    const rateLimiter = new InMemoryRateLimiter();
    const turnstile = new FakeTurnstileVerifier();

    const useCase = new ValidateCouponUseCase({
      couponRepo,
      rateLimiter,
      turnstileVerifier: turnstile,
      nowProvider: () => new Date("2026-12-15T12:00:00Z"),
    });

    for (let i = 0; i < 3; i += 1) {
      await expect(
        useCase.execute({
          code: `CUPOMFAKE${i}`,
          subtotalCents: 20000,
          ipAddress: "10.0.5.1",
        }),
      ).rejects.toThrow(DomainError);
    }

    // 4ª tentativa sem Turnstile é barrada mesmo para cupom válido
    await expect(
      useCase.execute({
        code: "BEMVINDO10",
        subtotalCents: 20000,
        ipAddress: "10.0.5.1",
      }),
    ).rejects.toThrow(TurnstileRequiredError);

    // Com Turnstile válido, aplica corretamente
    const evaluated = await useCase.execute({
      code: "bemvindo10",
      subtotalCents: 20000,
      ipAddress: "10.0.5.1",
      turnstileToken: "valid-turnstile-token",
    });

    expect(evaluated.discountCents).toBe(2000);
    expect(evaluated.finalSubtotalCents).toBe(18000);
  });
});

describe("CalculateShippingUseCase e MelhorEnvioShippingProvider", () => {
  it("deve validar CEP brasileiro e calcular opções ordenadas por menor preço", async () => {
    expect(normalizeBrazilianZip("01001-000")).toBe("01001000");
    expect(() => normalizeBrazilianZip("1234")).toThrow(DomainError);

    const provider = new MelhorEnvioShippingProvider({ allowLocalFallback: true });
    const useCase = new CalculateShippingUseCase(provider, "01001000");

    const quotes = await useCase.execute({
      destinationZip: "20040-020",
      items: [
        {
          variantId: "v1",
          productId: "p1",
          productName: "Tee",
          productSlug: "tee",
          sku: "SKU-1",
          size: "G",
          colorName: "Preto",
          imageUrl: null,
          unitPriceCents: 19990,
          quantity: 2,
          lineTotalCents: 39980,
          availableStock: 5,
          weightGrams: 350,
          widthCm: 25,
          heightCm: 5,
          lengthCm: 30,
        },
      ],
    });

    expect(quotes.length).toBeGreaterThanOrEqual(2);
    expect(quotes[0]!.priceCents).toBeLessThanOrEqual(quotes[1]!.priceCents);
  });
});
