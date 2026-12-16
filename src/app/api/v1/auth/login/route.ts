import { NextResponse, type NextRequest } from "next/server";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import { createCartServices } from "@infra/factories/cart.factory";
import {
  buildAccessTokenCookie,
  buildRefreshTokenCookie,
  getCookieNames,
} from "@infra/security/cookie-manager";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import {
  attachCookies,
  extractClientIp,
  extractUserAgent,
  handleApiError,
} from "@infra/security/request-meta";
import { loginSchema } from "@infra/validation/auth.schemas";

export async function POST(request: NextRequest) {
  try {
    const auth = createAuthUseCases();
    assertSameOriginCsrf(request, auth.env.APP_URL);

    const body = loginSchema.parse(await request.json());

    const result = await auth.loginUser.execute({
      email: body.email,
      password: body.password,
      turnstileToken: body.turnstileToken,
      ipAddress: extractClientIp(request),
      userAgent: extractUserAgent(request),
    });

    // Merge seguro do carrinho de visitante (cookie HttpOnly) para o carrinho do usuário autenticado
    const cookieNames = getCookieNames(auth.isProduction);
    const rawGuestCart = request.cookies.get(cookieNames.guestCart)?.value;
    const cookiesToSet = [
      buildAccessTokenCookie(result.accessToken, auth.isProduction),
      buildRefreshTokenCookie(result.rawRefreshToken, auth.isProduction),
    ];

    if (rawGuestCart) {
      const cartServices = createCartServices();
      const guestHash = cartServices.tokenService.hashOpaqueToken(rawGuestCart);
      await cartServices.cartUseCases.mergeGuestCartOnLogin(guestHash, result.user.id);

      cookiesToSet.push({
        name: cookieNames.guestCart,
        value: "",
        httpOnly: true,
        secure: auth.isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
    }

    const response = NextResponse.json({ user: result.user }, { status: 200 });
    return attachCookies(response, cookiesToSet);
  } catch (error) {
    return handleApiError(error);
  }
}
