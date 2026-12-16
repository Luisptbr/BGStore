import { describe, expect, it } from "vitest";
import { sanitizeRedirectPath } from "@presentation/lib/redirect";

describe("sanitizeRedirectPath (Anti Open-Redirect)", () => {
  it("deve permitir caminhos internos relativos válidos", () => {
    expect(sanitizeRedirectPath("/checkout")).toBe("/checkout");
    expect(sanitizeRedirectPath("/minha-conta/pedidos?status=paid")).toBe(
      "/minha-conta/pedidos?status=paid",
    );
  });

  it("deve bloquear URLs externas, protocol-relative e contrabarras", () => {
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/");
    expect(sanitizeRedirectPath("//evil.com/phishing")).toBe("/");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/");
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeRedirectPath(null, "/minha-conta/pedidos")).toBe("/minha-conta/pedidos");
  });
});
