import { NextResponse, type NextRequest } from "next/server";
import { createCheckoutServices } from "@infra/factories/checkout.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { extractClientIp, handleApiError } from "@infra/security/request-meta";
import { createCheckoutSchema } from "@infra/validation/checkout.schemas";

export async function POST(request: NextRequest) {
  try {
    const services = createCheckoutServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    // Exige usuário autenticado, ativo e com emailVerified !== null confirmado no banco
    const session = await requireAuth(request, { checkDatabase: true });
    const body = createCheckoutSchema.parse(await request.json());

    const result = await services.createCheckoutOrder.execute({
      userId: session.userId,
      addressId: body.addressId,
      shippingServiceId: body.shippingServiceId,
      paymentMethod: body.paymentMethod,
      couponCode: body.couponCode,
      cardToken: body.cardToken,
      installments: body.installments,
      idempotencyKey: body.idempotencyKey,
      turnstileToken: body.turnstileToken,
      ipAddress: extractClientIp(request),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
