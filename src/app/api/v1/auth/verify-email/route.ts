import { NextResponse } from "next/server";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { extractClientIp, handleApiError } from "@infra/security/request-meta";
import { verifyEmailSchema } from "@infra/validation/auth.schemas";

export async function POST(request: Request) {
  try {
    const auth = createAuthUseCases();
    assertSameOriginCsrf(request, auth.env.APP_URL);

    const body = verifyEmailSchema.parse(await request.json());

    const result = await auth.verifyEmail.execute({
      rawToken: body.token,
      ipAddress: extractClientIp(request),
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
