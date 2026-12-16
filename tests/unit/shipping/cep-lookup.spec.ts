import { describe, expect, it, vi } from "vitest";
import { DomainError } from "@core/domain/errors/domain-error";
import { CepLookupService } from "@infra/shipping/cep-lookup.service";

describe("CepLookupService (ViaCEP + Fallback BrasilAPI)", () => {
  it("deve consultar CEP válido no ViaCEP e retornar endereço normalizado", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        cep: "08730-808",
        logradouro: "Rua Exemplo Street",
        bairro: "Centro",
        localidade: "Mogi das Cruzes",
        uf: "sp",
      }),
    });

    const service = new CepLookupService(fetchMock);
    const result = await service.lookup("08730-808");

    expect(result).toEqual({
      zipCode: "08730808",
      street: "Rua Exemplo Street",
      neighborhood: "Centro",
      city: "Mogi das Cruzes",
      state: "SP",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://viacep.com.br/ws/08730808/json/");
  });

  it("deve lançar 404 quando ViaCEP retornar erro=true (CEP inexistente)", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ erro: true }),
    });

    const service = new CepLookupService(fetchMock);
    await expect(service.lookup("99999-999")).rejects.toThrow(DomainError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("deve acionar fallback BrasilAPI automaticamente se o ViaCEP falhar", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("ETIMEDOUT"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          cep: "01001000",
          street: "Praça da Sé",
          neighborhood: "Sé",
          city: "São Paulo",
          state: "SP",
        }),
      });

    const service = new CepLookupService(fetchMock);
    const result = await service.lookup("01001000");

    expect(result).toEqual({
      zipCode: "01001000",
      street: "Praça da Sé",
      neighborhood: "Sé",
      city: "São Paulo",
      state: "SP",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://brasilapi.com.br/api/cep/v1/01001000");
  });

  it("deve bloquear entrada inválida antes de qualquer chamada externa (anti-SSRF)", async () => {
    const fetchMock = vi.fn();
    const service = new CepLookupService(fetchMock);

    await expect(service.lookup("../../etc/passwd")).rejects.toThrow(DomainError);
    await expect(service.lookup("1234")).rejects.toThrow(DomainError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
