import { describe, expect, it } from "vitest";
import { DomainError } from "@core/domain/errors/domain-error";
import { Email } from "@core/domain/value-objects/email";
import { Password } from "@core/domain/value-objects/password";
import { Slug } from "@core/domain/value-objects/slug";

describe("Email Value Object", () => {
  it("deve normalizar espaços e letras maiúsculas", () => {
    const email = Email.create("  Luis.BG@ChatubaStore.COM.BR  ");
    expect(email.value).toBe("luis.bg@chatubastore.com.br");
  });

  it("deve bloquear tentativas de CRLF header injection", () => {
    expect(() => Email.create("user@test.com\r\nBcc: evil@attacker.com")).toThrow(DomainError);
    expect(() => Email.create("user@test.com\n")).toThrow(DomainError);
  });

  it("deve rejeitar formatos inválidos e endereços acima de 254 caracteres", () => {
    expect(() => Email.create("invalido")).toThrow(DomainError);
    expect(() => Email.create("sem-dominio@")).toThrow(DomainError);
    expect(() => Email.create(`${"a".repeat(250)}@b.com`)).toThrow(DomainError);
  });
});

describe("Slug Value Object", () => {
  it("deve converter nomes streetwear com acentos em slugs URL-safe", () => {
    const slug = Slug.fromText("Camiseta Oversized — Edição Limitada: Dragão & Néon!");
    expect(slug.value).toBe("camiseta-oversized-edicao-limitada-dragao-neon");
  });

  it("deve rejeitar texto vazio ou composto apenas por símbolos", () => {
    expect(() => Slug.fromText("   !!!   ")).toThrow(DomainError);
    expect(() => Slug.create("Slug_Invalido")).toThrow(DomainError);
  });
});

describe("Password Value Object", () => {
  it("deve aceitar senha que atende à política OWASP", () => {
    const password = Password.create("Chatuba#Drop2026");
    expect(password.value).toBe("Chatuba#Drop2026");
  });

  it("deve rejeitar senhas curtas, fracas ou excessivamente longas (anti-DoS)", () => {
    expect(() => Password.create("Curta1!")).toThrow(DomainError);
    expect(() => Password.create("semmaiuscula1!")).toThrow(DomainError);
    expect(() => Password.create("SEMMINUSCULA1!")).toThrow(DomainError);
    expect(() => Password.create("SemNumeroAqui!")).toThrow(DomainError);
    expect(() => Password.create("SemSimbolo1234")).toThrow(DomainError);
    expect(() => Password.create(`Aa1!${"x".repeat(130)}`)).toThrow(DomainError);
  });
});
