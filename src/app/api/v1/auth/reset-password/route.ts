import { NextResponse } from "next/server";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import { buildClearAuthCookies } from "@infra/security/cookie-manager";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import {
  attachCookies,
  extractClientIp,
  handleApiError,
} from "@infra/security/request-meta";
import { resetPasswordSchema } from "@infra/validation/auth.schemas";

export async function POST(request: Request) {
  try {
    const auth = createAuthUseCases();
    assertSameOriginCsrf(request, auth.env.APP_URL);

    const body = resetPasswordSchema.parse(await request.json());

    const result = await auth.resetPassword.execute({
      rawToken: body.token,
      newPassword: body.newPassword,
      ipAddress: extractClientIp(request),
    });

    const response = NextResponse.json(result, { status: 200 });
    return attachCookies(response, buildClearAuthCookies(auth.isProduction));
  } catch (error) {
    return handleApiError(error);
  }
}
