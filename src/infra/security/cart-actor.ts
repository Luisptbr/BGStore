import type { NextRequest } from "next/server";
import type { ITokenService } from "@core/application/ports/security.ports";
import type { CartActor } from "@core/application/use-cases/cart/cart.use-cases";
import {
  buildGuestCartCookie,
  getCookieNames,
  type SecureCookieDescriptor,
} from "@infra/security/cookie-manager";

export interface ResolvedCartActor {
  actor: CartActor;
  newGuestCookie: SecureCookieDescriptor | null;
}

/**
 * Resolve o dono da sacola: usuário autenticado (Access Token válido) ou visitante (cookie HttpOnly).
 * Desenvolvedor: Luis "BG"
 */
export async function resolveCartActor(
  request: NextRequest,
  tokenService: ITokenService,
  isProduction: boolean,
  createGuestIfMissing: boolean,
): Promise<ResolvedCartActor> {
  const cookieNames = getCookieNames(isProduction);
  const accessToken = request.cookies.get(cookieNames.accessToken)?.value ?? "";

  if (accessToken) {
    const session = await tokenService.verifyAccessToken(accessToken);
    if (session) {
      return {
        actor: { userId: session.sub },
        newGuestCookie: null,
      };
    }
  }

  const existingGuestToken = request.cookies.get(cookieNames.guestCart)?.value;
  if (existingGuestToken) {
    return {
      actor: { guestTokenHash: tokenService.hashOpaqueToken(existingGuestToken) },
      newGuestCookie: null,
    };
  }

  if (!createGuestIfMissing) {
    return { actor: {}, newGuestCookie: null };
  }

  const generated = tokenService.generateOpaqueToken(32);
  return {
    actor: { guestTokenHash: generated.tokenHash },
    newGuestCookie: buildGuestCartCookie(generated.rawToken, isProduction),
  };
}
