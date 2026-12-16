import { NextResponse, type NextRequest } from "next/server";
import { SaveConsentUseCase } from "@core/application/use-cases/consent/save-consent.use-case";
import { getServerEnv } from "@infra/config/env";
import { prisma } from "@infra/database/prisma";
import { PrismaConsentLogRepository } from "@infra/database/repositories/prisma-consent.repository";
import {
  CONSENT_COOKIE_MAX_AGE_SECONDS,
  getCookieNames,
} from "@infra/security/cookie-manager";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import {
  extractClientIp,
  extractUserAgent,
  handleApiError,
} from "@infra/security/request-meta";
import { CryptoTokenService } from "@infra/security/token-service";
import { saveConsentSchema } from "@infra/validation/consent.schemas";

export async function POST(request: NextRequest) {
  try {
    const env = getServerEnv();
    const isProduction = env.NODE_ENV === "production";
    assertSameOriginCsrf(request, env.APP_URL);

    const body = saveConsentSchema.parse(await request.json());
    const cookieNames = getCookieNames(isProduction);
    const tokenService = new CryptoTokenService(env.JWT_ACCESS_SECRET);

    // Associa userId opcionalmente se houver sessão autenticada válida
    const accessToken = request.cookies.get(cookieNames.accessToken)?.value ?? "";
    const session = accessToken ? await tokenService.verifyAccessToken(accessToken) : null;

    let existingAnonymousId: string | undefined;
    const rawConsentCookie = request.cookies.get(cookieNames.consent)?.value;
    if (rawConsentCookie) {
      try {
        const parsed = JSON.parse(rawConsentCookie) as { anonymousId?: string };
        existingAnonymousId = parsed.anonymousId;
      } catch {
        existingAnonymousId = undefined;
      }
    }

    const useCase = new SaveConsentUseCase(
      new PrismaConsentLogRepository(prisma),
      tokenService,
    );

    const result = await useCase.execute({
      userId: session?.sub ?? null,
      existingAnonymousId,
      preferences: body.preferences,
      analytics: body.analytics,
      marketing: body.marketing,
      ipAddress: extractClientIp(request),
      userAgent: extractUserAgent(request),
    });

    const response = NextResponse.json(result, { status: 201 });
    response.cookies.set(cookieNames.consent, JSON.stringify(result.consent), {
      httpOnly: false, // Precisa ser lido pelo cliente para habilitar/bloquear scripts opcionais
      secure: isProduction,
      sameSite: "lax",
      path: "/",
      maxAge: CONSENT_COOKIE_MAX_AGE_SECONDS,
    });

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
