import type {
  CartItemView,
  IShippingProvider,
  ShippingQuoteOption,
} from "@core/application/ports/cart.ports";
import { DomainError } from "@core/domain/errors/domain-error";

/**
 * Sanitiza e valida CEP brasileiro (exatamente 8 dígitos).
 */
export function normalizeBrazilianZip(rawZip: string): string {
  const digits = rawZip.replace(/\D/g, "");
  if (digits.length !== 8) {
    throw new DomainError("Informe um CEP brasileiro válido com 8 dígitos.", "INVALID_ZIP", 400);
  }
  return digits;
}

/**
 * Calcula cotações de frete usando exclusivamente peso e dimensões reais dos produtos no banco.
 * Desenvolvedor: Luis "BG"
 */
export class CalculateShippingUseCase {
  constructor(
    private readonly shippingProvider: IShippingProvider,
    private readonly originZip: string,
  ) {}

  public async execute(input: {
    destinationZip: string;
    items: CartItemView[];
  }): Promise<ShippingQuoteOption[]> {
    const cleanDestinationZip = normalizeBrazilianZip(input.destinationZip);
    const cleanOriginZip = normalizeBrazilianZip(this.originZip);

    if (input.items.length === 0) {
      throw new DomainError(
        "Adicione ao menos uma peça na sacola para calcular o frete.",
        "EMPTY_CART",
        400,
      );
    }

    const packageItems = input.items.map((item) => ({
      weightGrams: item.weightGrams,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      lengthCm: item.lengthCm,
      quantity: item.quantity,
      insuranceValueCents: item.unitPriceCents,
    }));

    const quotes = await this.shippingProvider.quoteShipping({
      originZip: cleanOriginZip,
      destinationZip: cleanDestinationZip,
      items: packageItems,
    });

    return [...quotes].sort((a, b) => a.priceCents - b.priceCents);
  }
}
