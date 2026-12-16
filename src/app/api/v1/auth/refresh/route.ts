import { NextResponse, type NextRequest } from "next/server";
import {
  TokenReuseDetectedError,
  UnauthorizedError,
} from "@core/domain/errors/auth-errors";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import {
  buildAccessTokenCookie,
  buildClearAuthCookies,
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

export async function POST(request: NextRequest) {
  const auth = createAuthUseCases();

  try {
    assertSameOriginCsrf(request, auth.env.APP_URL);

    const cookieNames = getCookieNames(auth.isProduction);
    const rawRefreshToken = request.cookies.get(cookieNames.refreshToken)?.value ?? "";

    const result = await auth.refreshSession.execute({
      rawRefreshToken,
      ipAddress: extractClientIp(request),
      userAgent: extractUserAgent(request),
    });

    const response = NextResponse.json({ refreshed: true }, { status: 200 });

    return attachCookies(response, [
      buildAccessTokenCookie(result.accessToken, auth.isProduction),
      buildRefreshTokenCookie(result.rawRefreshToken, auth.isProduction),
    ]);
  } catch (error) {
    const response = handleApiError(error);

    if (error instanceof TokenReuseDetectedError || error instanceof UnauthorizedError) {
      return attachCookies(response, buildClearAuthCookies(auth.isProduction));
    }

    return response;
  }
}
