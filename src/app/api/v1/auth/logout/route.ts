import { NextResponse, type NextRequest } from "next/server";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import { buildClearAuthCookies, getCookieNames } from "@infra/security/cookie-manager";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { attachCookies, handleApiError } from "@infra/security/request-meta";

export async function POST(request: NextRequest) {
  try {
    const auth = createAuthUseCases();
    assertSameOriginCsrf(request, auth.env.APP_URL);

    const cookieNames = getCookieNames(auth.isProduction);
    const rawRefreshToken = request.cookies.get(cookieNames.refreshToken)?.value;

    await auth.logout.execute(rawRefreshToken);

    const response = NextResponse.json({ loggedOut: true }, { status: 200 });
    return attachCookies(response, buildClearAuthCookies(auth.isProduction));
  } catch (error) {
    return handleApiError(error);
  }
}
