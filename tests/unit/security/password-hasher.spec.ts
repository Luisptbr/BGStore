import { describe, expect, it } from "vitest";
import { Argon2PasswordHasher } from "@infra/security/password-hasher";

describe("Argon2PasswordHasher", () => {
  // Parâmetros reduzidos apenas no teste unitário para manter a suíte rápida,
  // mantendo o algoritmo Argon2id real.
  const hasher = new Argon2PasswordHasher({
    memoryCost: 4096,
    timeCost: 2,
    parallelism: 1,
  });

  it("deve gerar hash Argon2id com salt único e validar senha correta", async () => {
    const hash1 = await hasher.hash("Chatuba#2026!");
    const hash2 = await hasher.hash("Chatuba#2026!");

    expect(hash1.startsWith("$argon2id$")).toBe(true);
    expect(hash1).not.toBe(hash2);
    expect(await hasher.verify("Chatuba#2026!", hash1)).toBe(true);
    expect(await hasher.verify("SenhaErrada#2026!", hash1)).toBe(false);
  });

  it("deve retornar false com segurança quando o hash estiver corrompido ou vazio", async () => {
    expect(await hasher.verify("Chatuba#2026!", "hash-malformado")).toBe(false);
    expect(await hasher.verify("", "$argon2id$v=19$m=4096,t=2,p=1$abc$def")).toBe(false);
  });
});
