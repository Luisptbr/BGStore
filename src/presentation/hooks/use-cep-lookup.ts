"use client";

import { useCallback, useRef, useState } from "react";
import type { CepAddressResult } from "@infra/shipping/cep-lookup.service";

export function formatZipMask(rawValue: string): string {
  const digits = rawValue.replace(/\D/g, "").slice(0, 8);
  if (digits.length > 5) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return digits;
}

/**
 * Hook de consulta automática de CEP assim que o usuário completa 8 dígitos.
 * Cancela requisições anteriores (AbortController) para evitar race condition na digitação.
 * Desenvolvedor: Luis "BG"
 */
export function useCepLookup() {
  const [searchingCep, setSearchingCep] = useState(false);
  const [cepError, setCepError] = useState<string | null>(null);
  const lastFetchedZipRef = useRef<string>("");
  const abortControllerRef = useRef<AbortController | null>(null);

  const lookupCep = useCallback(
    async (
      rawZip: string,
      onResolved: (address: CepAddressResult) => void,
    ): Promise<void> => {
      const digits = rawZip.replace(/\D/g, "");

      if (digits.length < 8) {
        setCepError(null);
        lastFetchedZipRef.current = "";
        return;
      }

      if (digits.length !== 8 || digits === lastFetchedZipRef.current) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setSearchingCep(true);
      setCepError(null);

      try {
        const response = await fetch(`/api/v1/cep/${digits}`, {
          signal: controller.signal,
        });

        const data = (await response.json()) as {
          address?: CepAddressResult;
          error?: { message?: string };
        };

        if (response.ok && data.address) {
          lastFetchedZipRef.current = digits;
          onResolved(data.address);
        } else {
          setCepError(data.error?.message ?? "CEP não encontrado.");
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          setCepError("Erro ao consultar CEP. Você pode preencher manualmente.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchingCep(false);
        }
      }
    },
    [],
  );

  return { searchingCep, cepError, lookupCep };
}
