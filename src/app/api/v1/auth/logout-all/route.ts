import { NextResponse, type NextRequest } from "next/server";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { buildClearAuthCookies } from "@infra/security/cookie-manager";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import {
  attachCookies,
  extractClientIp,
  handleApiError,
} from "@infra/security/request-meta";

export async function POST(request: NextRequest) {
  try {
    const auth = createAuthUseCases();
    assertSameOriginCsrf(request, auth.env.APP_URL);

    const session = await requireAuth(request, { checkDatabase: true });
    await auth.revokeAllSessions.execute(session.userId, extractClientIp(request));

    const response = NextResponse.json(
      { message: "Todas as sessões foram encerradas com sucesso." },
      { status: 200 },
    );

    return attachCookies(response, buildClearAuthCookies(auth.isProduction));
  } catch (error) {
    return handleApiError(error);
  }
}
