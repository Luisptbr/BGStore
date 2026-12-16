import { describe, expect, it } from "vitest";
import {
  buildAccessTokenCookie,
  buildClearAuthCookies,
  buildGuestCartCookie,
  buildRefreshTokenCookie,
  REFRESH_TOKEN_PATH,
} from "@infra/security/cookie-manager";

describe("CookieManager", () => {
  it("deve usar prefixos __Host- e __Secure- em produção conforme RFC 6265bis", () => {
    const access = buildAccessTokenCookie("jwt-value", true);
    const refresh = buildRefreshTokenCookie("rt-value", true);
    const cart = buildGuestCartCookie("cart-value", true);

    expect(access).toMatchObject({
      name: "__Host-chatuba_at",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });

    expect(refresh).toMatchObject({
      name: "__Secure-chatuba_rt",
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: REFRESH_TOKEN_PATH,
    });

    expect(cart).toMatchObject({
      name: "__Host-chatuba_cart",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });
  });

  it("deve adaptar nomes e flag Secure em desenvolvimento local (HTTP WSL)", () => {
    const access = buildAccessTokenCookie("jwt-value", false);
    const refresh = buildRefreshTokenCookie("rt-value", false);

    expect(access.name).toBe("chatuba_at");
    expect(access.httpOnly).toBe(true);
    expect(access.secure).toBe(false);

    expect(refresh.name).toBe("chatuba_rt");
    expect(refresh.httpOnly).toBe(true);
    expect(refresh.sameSite).toBe("strict");
  });

  it("deve gerar cookies de limpeza com maxAge=0 para ambos os tokens", () => {
    const cleared = buildClearAuthCookies(true);

    expect(cleared).toHaveLength(2);
    expect(cleared.every((cookie) => cookie.maxAge === 0 && cookie.value === "")).toBe(true);
  });
});
