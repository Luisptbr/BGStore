import { describe, expect, it } from "vitest";
import { AesGcmPiiCryptoService } from "@infra/security/pii-crypto";

const TEST_KEY_HEX = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const TEST_PEPPER = "chatuba-pepper-super-secreto-2026";

describe("AesGcmPiiCryptoService", () => {
  const cryptoService = new AesGcmPiiCryptoService(TEST_KEY_HEX, TEST_PEPPER);

  it("deve gerar HMAC determinístico com pepper para busca segura de PII", () => {
    const hash1 = cryptoService.hashWithPepper("12345678909");
    const hash2 = cryptoService.hashWithPepper("12345678909");

    expect(hash1).toHaveLength(64);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toContain("12345678909");
  });

  it("deve criptografar com IV aleatório e descriptografar fielmente com AES-256-GCM", () => {
    const cipher1 = cryptoService.encrypt("123.456.789-09");
    const cipher2 = cryptoService.encrypt("123.456.789-09");

    expect(cipher1).not.toBe(cipher2);
    expect(cryptoService.decrypt(cipher1)).toBe("123.456.789-09");
    expect(cryptoService.decrypt(cipher2)).toBe("123.456.789-09");
  });

  it("deve falhar na descriptografia se o ciphertext for adulterado", () => {
    const cipher = cryptoService.encrypt("123.456.789-09");
    const parts = cipher.split(".");
    const tampered = `${parts[0]}.${parts[1]}.AAAA${parts[2]?.slice(4) ?? ""}`;

    expect(() => cryptoService.decrypt(tampered)).toThrow();
  });
});
