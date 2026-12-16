import { NextResponse } from "next/server";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import {
  extractClientIp,
  extractUserAgent,
  handleApiError,
} from "@infra/security/request-meta";
import { resendVerificationSchema } from "@infra/validation/auth.schemas";

export async function POST(request: Request) {
  try {
    const auth = createAuthUseCases();
    assertSameOriginCsrf(request, auth.env.APP_URL);

    const body = resendVerificationSchema.parse(await request.json());

    const result = await auth.resendVerification.execute({
      email: body.email,
      turnstileToken: body.turnstileToken,
      ipAddress: extractClientIp(request),
      userAgent: extractUserAgent(request),
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
