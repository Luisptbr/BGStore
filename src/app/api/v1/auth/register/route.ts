import { NextResponse } from "next/server";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import {
  extractClientIp,
  extractUserAgent,
  handleApiError,
} from "@infra/security/request-meta";
import { registerSchema } from "@infra/validation/auth.schemas";

export async function POST(request: Request) {
  try {
    const auth = createAuthUseCases();
    assertSameOriginCsrf(request, auth.env.APP_URL);

    const body = registerSchema.parse(await request.json());

    const result = await auth.registerUser.execute({
      name: body.name,
      email: body.email,
      password: body.password,
      turnstileToken: body.turnstileToken,
      ipAddress: extractClientIp(request),
      userAgent: extractUserAgent(request),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
