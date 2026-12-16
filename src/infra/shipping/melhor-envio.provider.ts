import type {
  IShippingProvider,
  ShippingPackageItem,
  ShippingQuoteOption,
} from "@core/application/ports/cart.ports";
import { DomainError } from "@core/domain/errors/domain-error";

interface MelhorEnvioApiQuote {
  id: number;
  name: string;
  price?: string;
  delivery_time?: number;
  error?: string;
  company?: {
    name?: string;
  };
}

type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Pick<Response, "ok" | "json">>;

/**
 * Provedor de frete integrado à API do Melhor Envio (Correios PAC/SEDEX e transportadoras).
 * Em desenvolvimento local sem token, utiliza simulação determinística por peso e região de CEP.
 * Desenvolvedor: Luis "BG"
 */
export class MelhorEnvioShippingProvider implements IShippingProvider {
  private readonly token: string;
  private readonly sandbox: boolean;
  private readonly allowLocalFallback: boolean;
  private readonly fetchImpl: FetchLike;

  constructor(options: {
    token?: string;
    sandbox?: boolean;
    allowLocalFallback?: boolean;
    fetchImpl?: FetchLike;
  }) {
    this.token = options.token?.trim() ?? "";
    this.sandbox = options.sandbox ?? true;
    this.allowLocalFallback = options.allowLocalFallback ?? false;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  public async quoteShipping(input: {
    originZip: string;
    destinationZip: string;
    items: ShippingPackageItem[];
  }): Promise<ShippingQuoteOption[]> {
    if (!this.token) {
      if (this.allowLocalFallback) {
        return this.computeDeterministicLocalQuotes(input.originZip, input.destinationZip, input.items);
      }

      throw new DomainError(
        "Serviço de cálculo de frete indisponível no momento.",
        "SHIPPING_NOT_CONFIGURED",
        503,
      );
    }

    const baseUrl = this.sandbox
      ? "https://sandbox.melhorenvio.com.br"
      : "https://melhorenvio.com.br";

    const response = await this.fetchImpl(`${baseUrl}/api/v2/me/shipment/calculate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "ChatubaStore (contato@chatubastore.com.br)",
      },
      body: JSON.stringify({
        from: { postal_code: input.originZip },
        to: { postal_code: input.destinationZip },
        products: input.items.map((item, idx) => ({
          id: `item-${idx + 1}`,
          width: item.widthCm,
          height: item.heightCm,
          length: item.lengthCm,
          weight: Number((item.weightGrams / 1000).toFixed(3)),
          insurance_value: Number((item.insuranceValueCents / 100).toFixed(2)),
          quantity: item.quantity,
        })),
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (!response.ok) {
      throw new DomainError(
        "Não foi possível consultar o frete junto às transportadoras.",
        "SHIPPING_QUOTE_FAILED",
        502,
      );
    }

    const payload = (await response.json()) as MelhorEnvioApiQuote[];

    return payload
      .filter((quote) => !quote.error && quote.price && Number(quote.price) > 0)
      .map((quote) => ({
        serviceId: `me-${quote.id}`,
        carrier: quote.company?.name ?? "Correios",
        serviceName: quote.name,
        priceCents: Math.round(Number(quote.price) * 100),
        estimatedDays: Math.max(1, Number(quote.delivery_time ?? 5)),
      }));
  }

  private computeDeterministicLocalQuotes(
    originZip: string,
    destinationZip: string,
    items: ShippingPackageItem[],
  ): ShippingQuoteOption[] {
    const totalWeightGrams = items.reduce((acc, item) => acc + item.weightGrams * item.quantity, 0);
    const weightFactor = Math.max(1, Math.ceil(totalWeightGrams / 500));
    const sameRegion = originZip[0] === destinationZip[0];
    const distanceMultiplier = sameRegion ? 1 : 1.45;

    const pacCents = Math.round((1890 + (weightFactor - 1) * 350) * distanceMultiplier);
    const sedexCents = Math.round((3190 + (weightFactor - 1) * 520) * distanceMultiplier);

    return [
      {
        serviceId: "correios-pac",
        carrier: "Correios",
        serviceName: "PAC",
        priceCents: pacCents,
        estimatedDays: sameRegion ? 5 : 9,
      },
      {
        serviceId: "correios-sedex",
        carrier: "Correios",
        serviceName: "SEDEX",
        priceCents: sedexCents,
        estimatedDays: sameRegion ? 2 : 4,
      },
    ];
  }
}
