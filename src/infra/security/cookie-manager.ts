/**
 * Gerenciador de cookies seguros conforme RFC 6265bis (HttpOnly, Secure, SameSite).
 * Em produção utiliza prefixos __Host- (Path=/) e __Secure- (Path restrito para refresh).
 * Desenvolvedor: Luis "BG"
 */

export interface SecureCookieDescriptor {
  name: string;
  value: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "strict" | "lax" | "none";
  path: string;
  maxAge: number;
}

export interface CookieNames {
  accessToken: string;
  refreshToken: string;
  guestCart: string;
  consent: string;
}

export const ACCESS_TOKEN_MAX_AGE_SECONDS = 15 * 60; // 15 minutos
export const REFRESH_TOKEN_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 dias
export const GUEST_CART_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 dias
export const CONSENT_COOKIE_MAX_AGE_SECONDS = 180 * 24 * 60 * 60; // 180 dias

export const REFRESH_TOKEN_PATH = "/api/v1/auth";

export function getCookieNames(isProduction: boolean): CookieNames {
  return {
    accessToken: isProduction ? "__Host-chatuba_at" : "chatuba_at",
    refreshToken: isProduction ? "__Secure-chatuba_rt" : "chatuba_rt",
    guestCart: isProduction ? "__Host-chatuba_cart" : "chatuba_cart",
    consent: "chatuba_consent",
  };
}

export function buildAccessTokenCookie(
  token: string,
  isProduction: boolean,
  maxAge = ACCESS_TOKEN_MAX_AGE_SECONDS,
): SecureCookieDescriptor {
  return {
    name: getCookieNames(isProduction).accessToken,
    value: token,
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge,
  };
}

export function buildRefreshTokenCookie(
  rawRefreshToken: string,
  isProduction: boolean,
  maxAge = REFRESH_TOKEN_MAX_AGE_SECONDS,
): SecureCookieDescriptor {
  return {
    name: getCookieNames(isProduction).refreshToken,
    value: rawRefreshToken,
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
    path: REFRESH_TOKEN_PATH,
    maxAge,
  };
}

export function buildGuestCartCookie(
  rawCartToken: string,
  isProduction: boolean,
): SecureCookieDescriptor {
  return {
    name: getCookieNames(isProduction).guestCart,
    value: rawCartToken,
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: GUEST_CART_MAX_AGE_SECONDS,
  };
}

export function buildClearAuthCookies(isProduction: boolean): SecureCookieDescriptor[] {
  const names = getCookieNames(isProduction);

  return [
    {
      name: names.accessToken,
      value: "",
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    },
    {
      name: names.refreshToken,
      value: "",
      httpOnly: true,
      secure: isProduction,
      sameSite: "strict",
      path: REFRESH_TOKEN_PATH,
      maxAge: 0,
    },
  ];
}
