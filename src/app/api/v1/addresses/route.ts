import { NextResponse, type NextRequest } from "next/server";
import { createCheckoutServices } from "@infra/factories/checkout.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { handleApiError } from "@infra/security/request-meta";
import { createAddressSchema } from "@infra/validation/checkout.schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, { checkDatabase: true });
    const services = createCheckoutServices();
    const addresses = await services.addressRepo.listByUser(session.userId);
    return NextResponse.json({ addresses }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const services = createCheckoutServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const session = await requireAuth(request, { checkDatabase: true });
    const body = createAddressSchema.parse(await request.json());

    const address = await services.addressRepo.createForUser(session.userId, body);
    return NextResponse.json({ address }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
