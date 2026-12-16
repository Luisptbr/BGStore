import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@core/domain/errors/auth-errors";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { verifyAccessTokenEdge } from "@infra/security/edge-jwt";
import { CryptoTokenService } from "@infra/security/token-service";

const TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("CSRF Guard (Same-Origin)", () => {
  it("deve permitir requisições GET sem Origin e POST da mesma origem", () => {
    const getReq = new Request("https://chatubastore.com.br/api/v1/auth/me", { method: "GET" });
    expect(() => assertSameOriginCsrf(getReq, "https://chatubastore.com.br")).not.toThrow();

    const validPost = new Request("https://chatubastore.com.br/api/v1/auth/login", {
      method: "POST",
      headers: { origin: "https://chatubastore.com.br" },
    });
    expect(() => assertSameOriginCsrf(validPost, "https://chatubastore.com.br")).not.toThrow();
  });

  it("deve bloquear POST de origem externa ou sem cabeçalhos Origin/Referer", () => {
    const crossSitePost = new Request("https://chatubastore.com.br/api/v1/auth/login", {
      method: "POST",
      headers: { origin: "https://evil-attacker.com" },
    });
    expect(() => assertSameOriginCsrf(crossSitePost, "https://chatubastore.com.br")).toThrow(
      ForbiddenError,
    );

    const missingHeadersPost = new Request("https://chatubastore.com.br/api/v1/auth/login", {
      method: "POST",
    });
    expect(() =>
      assertSameOriginCsrf(missingHeadersPost, "https://chatubastore.com.br"),
    ).toThrow(ForbiddenError);
  });
});

describe("Edge JWT Verifier", () => {
  it("deve validar Access Token emitido pelo CryptoTokenService e rejeitar adulterações", async () => {
    const tokenService = new CryptoTokenService(TEST_SECRET);
    const jwt = await tokenService.signAccessToken({
      sub: "admin-1",
      role: "ADMIN",
      emailVerified: true,
      sid: "family-1",
    });

    const verified = await verifyAccessTokenEdge(jwt, TEST_SECRET);
    expect(verified).toEqual({
      sub: "admin-1",
      role: "ADMIN",
      emailVerified: true,
      sid: "family-1",
    });

    expect(await verifyAccessTokenEdge(`${jwt}x`, TEST_SECRET)).toBeNull();
    expect(await verifyAccessTokenEdge(jwt, "segredo-curto")).toBeNull();
  });
});
