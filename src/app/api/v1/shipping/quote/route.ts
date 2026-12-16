import { NextResponse, type NextRequest } from "next/server";
import { createCartServices } from "@infra/factories/cart.factory";
import { resolveCartActor } from "@infra/security/cart-actor";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { handleApiError } from "@infra/security/request-meta";
import { quoteShippingSchema } from "@infra/validation/cart.schemas";

export async function POST(request: NextRequest) {
  try {
    const services = createCartServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const body = quoteShippingSchema.parse(await request.json());
    const { actor } = await resolveCartActor(
      request,
      services.tokenService,
      services.isProduction,
      false,
    );

    const cart = await services.cartUseCases.getCart(actor);
    const quotes = await services.calculateShipping.execute({
      destinationZip: body.zipCode,
      items: cart.items,
    });

    return NextResponse.json({ quotes }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
