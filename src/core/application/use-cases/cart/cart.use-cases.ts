import type { CartView, ICartRepository } from "@core/application/ports/cart.ports";
import { computeAvailableStock } from "@core/application/use-cases/catalog/catalog.use-cases";
import { DomainError } from "@core/domain/errors/domain-error";

export const MAX_QUANTITY_PER_CART_ITEM = 10;
const GUEST_CART_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface CartActor {
  userId?: string;
  guestTokenHash?: string;
}

function emptyCart(): CartView {
  return {
    id: null,
    items: [],
    subtotalCents: 0,
    totalItems: 0,
  };
}

/**
 * Casos de uso do Carrinho Persistente (visitante via cookie HttpOnly ou cliente autenticado).
 * Valida estoque disponível real em cada adição/alteração.
 * Desenvolvedor: Luis "BG"
 */
export class CartUseCases {
  constructor(
    private readonly cartRepo: ICartRepository,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public async getCart(actor: CartActor): Promise<CartView> {
    if (actor.userId) {
      return (await this.cartRepo.findByUserId(actor.userId)) ?? emptyCart();
    }

    if (actor.guestTokenHash) {
      return (await this.cartRepo.findByGuestTokenHash(actor.guestTokenHash)) ?? emptyCart();
    }

    return emptyCart();
  }

  public async addItem(
    actor: CartActor,
    variantId: string,
    quantityToAdd: number,
  ): Promise<CartView> {
    if (!Number.isInteger(quantityToAdd) || quantityToAdd < 1) {
      throw new DomainError("Quantidade deve ser um número inteiro positivo.", "INVALID_QUANTITY");
    }

    const variant = await this.cartRepo.findVariantSnapshot(variantId);
    if (!variant || !variant.productIsActive || !variant.variantIsActive) {
      throw new DomainError("Produto ou variação indisponível.", "VARIANT_UNAVAILABLE", 404);
    }

    const availableStock = computeAvailableStock(variant.stockQuantity, variant.reservedQuantity);
    if (availableStock <= 0) {
      throw new DomainError("Esta variação está esgotada no momento.", "OUT_OF_STOCK", 409);
    }

    const cartId = await this.resolveOrCreateCartId(actor);
    const currentCart = await this.getCart(actor);
    const existingItem = currentCart.items.find((item) => item.variantId === variantId);
    const nextQuantity = (existingItem?.quantity ?? 0) + quantityToAdd;

    if (nextQuantity > MAX_QUANTITY_PER_CART_ITEM) {
      throw new DomainError(
        `Limite máximo de ${MAX_QUANTITY_PER_CART_ITEM} unidades por variação.`,
        "MAX_QUANTITY_EXCEEDED",
      );
    }

    if (nextQuantity > availableStock) {
      throw new DomainError(
        `Apenas ${availableStock} unidade(s) disponível(is) em estoque para esta variação.`,
        "INSUFFICIENT_STOCK",
        409,
      );
    }

    await this.cartRepo.upsertItem(cartId, variantId, nextQuantity);
    return this.getCart(actor);
  }

  public async updateItemQuantity(
    actor: CartActor,
    variantId: string,
    quantity: number,
  ): Promise<CartView> {
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new DomainError("Quantidade inválida.", "INVALID_QUANTITY");
    }

    const currentCart = await this.getCart(actor);
    if (!currentCart.id) {
      return emptyCart();
    }

    if (quantity === 0) {
      await this.cartRepo.removeItem(currentCart.id, variantId);
      return this.getCart(actor);
    }

    if (quantity > MAX_QUANTITY_PER_CART_ITEM) {
      throw new DomainError(
        `Limite máximo de ${MAX_QUANTITY_PER_CART_ITEM} unidades por variação.`,
        "MAX_QUANTITY_EXCEEDED",
      );
    }

    const variant = await this.cartRepo.findVariantSnapshot(variantId);
    if (!variant || !variant.productIsActive || !variant.variantIsActive) {
      await this.cartRepo.removeItem(currentCart.id, variantId);
      throw new DomainError("Esta peça não está mais disponível.", "VARIANT_UNAVAILABLE", 409);
    }

    const availableStock = computeAvailableStock(variant.stockQuantity, variant.reservedQuantity);
    if (quantity > availableStock) {
      throw new DomainError(
        `Estoque disponível insuficiente (${availableStock} unidade(s)).`,
        "INSUFFICIENT_STOCK",
        409,
      );
    }

    await this.cartRepo.upsertItem(currentCart.id, variantId, quantity);
    return this.getCart(actor);
  }

  public async removeItem(actor: CartActor, variantId: string): Promise<CartView> {
    const currentCart = await this.getCart(actor);
    if (!currentCart.id) {
      return emptyCart();
    }

    await this.cartRepo.removeItem(currentCart.id, variantId);
    return this.getCart(actor);
  }

  public async mergeGuestCartOnLogin(guestTokenHash: string, userId: string): Promise<void> {
    if (!guestTokenHash) {
      return;
    }

    await this.cartRepo.mergeGuestCartIntoUserCart(guestTokenHash, userId);
  }

  private async resolveOrCreateCartId(actor: CartActor): Promise<string> {
    if (actor.userId) {
      return this.cartRepo.getOrCreateForUser(actor.userId);
    }

    if (actor.guestTokenHash) {
      const expiresAt = new Date(this.nowProvider().getTime() + GUEST_CART_TTL_MS);
      return this.cartRepo.getOrCreateForGuest(actor.guestTokenHash, expiresAt);
    }

    throw new DomainError("Identificador de carrinho ausente.", "CART_ACTOR_REQUIRED", 400);
  }
}
