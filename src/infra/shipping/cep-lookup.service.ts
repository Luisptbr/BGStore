import { normalizeBrazilianZip } from "@core/application/use-cases/shipping/calculate-shipping.use-case";
import { DomainError } from "@core/domain/errors/domain-error";

export interface CepAddressResult {
  zipCode: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
}

interface ViaCepResponse {
  erro?: boolean | string;
  cep?: string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

interface BrasilApiCepResponse {
  cep?: string;
  street?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
}

type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Pick<Response, "ok" | "json">>;

const LOOKUP_TIMEOUT_MS = 4000;

/**
 * Serviço server-side de consulta de CEP brasileiro (ViaCEP com fallback BrasilAPI).
 * Valida estritamente 8 dígitos numéricos antes da chamada externa (proteção anti-SSRF).
 * Desenvolvedor: Luis "BG"
 */
export class CepLookupService {
  private readonly fetchImpl: FetchLike;

  constructor(fetchImpl: FetchLike = fetch) {
    this.fetchImpl = fetchImpl;
  }

  public async lookup(rawZipCode: string): Promise<CepAddressResult> {
    const cleanZip = normalizeBrazilianZip(rawZipCode);

    const viaCep = await this.queryViaCep(cleanZip);
    if (viaCep === "NOT_FOUND") {
      throw new DomainError("CEP não encontrado.", "CEP_NOT_FOUND", 404);
    }
    if (viaCep) {
      return viaCep;
    }

    const brasilApi = await this.queryBrasilApi(cleanZip);
    if (brasilApi) {
      return brasilApi;
    }

    throw new DomainError(
      "Não foi possível consultar o CEP no momento. Preencha o endereço manualmente.",
      "CEP_LOOKUP_UNAVAILABLE",
      502,
    );
  }

  private async queryViaCep(cleanZip: string): Promise<CepAddressResult | "NOT_FOUND" | null> {
    try {
      const response = await this.fetchImpl(`https://viacep.com.br/ws/${cleanZip}/json/`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as ViaCepResponse;
      if (data.erro === true || data.erro === "true") {
        return "NOT_FOUND";
      }

      if (!data.localidade || !data.uf) {
        return null;
      }

      return {
        zipCode: cleanZip,
        street: data.logradouro?.trim() ?? "",
        neighborhood: data.bairro?.trim() ?? "",
        city: data.localidade.trim(),
        state: data.uf.trim().toUpperCase(),
      };
    } catch {
      return null;
    }
  }

  private async queryBrasilApi(cleanZip: string): Promise<CepAddressResult | null> {
    try {
      const response = await this.fetchImpl(`https://brasilapi.com.br/api/cep/v1/${cleanZip}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as BrasilApiCepResponse;
      if (!data.city || !data.state) {
        return null;
      }

      return {
        zipCode: cleanZip,
        street: data.street?.trim() ?? "",
        neighborhood: data.neighborhood?.trim() ?? "",
        city: data.city.trim(),
        state: data.state.trim().toUpperCase(),
      };
    } catch {
      return null;
    }
  }
}
