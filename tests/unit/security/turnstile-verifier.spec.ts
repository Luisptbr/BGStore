import { describe, expect, it, vi } from "vitest";
import { CloudflareTurnstileVerifier } from "@infra/security/turnstile-verifier";

describe("CloudflareTurnstileVerifier", () => {
  it("deve rejeitar imediatamente token vazio sem chamar rede", async () => {
    const fetchMock = vi.fn();
    const verifier = new CloudflareTurnstileVerifier("secret-key", fetchMock);

    const result = await verifier.verify({ token: "   " });

    expect(result.success).toBe(false);
    expect(result.errorCodes).toContain("missing-input-response");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deve aprovar token válido quando action e hostname conferem", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        action: "register",
        hostname: "chatubastore.com.br",
      }),
    });

    const verifier = new CloudflareTurnstileVerifier("secret-key", fetchMock);
    const result = await verifier.verify({
      token: "valid-cf-token",
      remoteIp: "203.0.113.10",
      expectedAction: "register",
      expectedHostname: "chatubastore.com.br",
    });

    expect(result.success).toBe(true);
    expect(result.errorCodes).toEqual([]);
  });

  it("deve bloquear reaproveitamento de token de outra action ou outro hostname", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        action: "login",
        hostname: "outro-site.com",
      }),
    });

    const verifier = new CloudflareTurnstileVerifier("secret-key", fetchMock);

    const wrongAction = await verifier.verify({
      token: "valid-token",
      expectedAction: "checkout",
    });
    expect(wrongAction.success).toBe(false);
    expect(wrongAction.errorCodes).toContain("action-mismatch");

    const wrongHost = await verifier.verify({
      token: "valid-token",
      expectedAction: "login",
      expectedHostname: "chatubastore.com.br",
    });
    expect(wrongHost.success).toBe(false);
    expect(wrongHost.errorCodes).toContain("hostname-mismatch");
  });

  it("deve operar em modo fail-closed em erros HTTP ou falha de rede", async () => {
    const httpErrorVerifier = new CloudflareTurnstileVerifier(
      "secret-key",
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }),
    );
    const networkErrorVerifier = new CloudflareTurnstileVerifier(
      "secret-key",
      vi.fn().mockRejectedValue(new Error("ECONNREFUSED")),
    );

    expect((await httpErrorVerifier.verify({ token: "t1" })).success).toBe(false);
    expect((await networkErrorVerifier.verify({ token: "t2" })).success).toBe(false);
  });
});
