import { NextResponse, type NextRequest } from "next/server";
import { createCartServices } from "@infra/factories/cart.factory";
import { resolveCartActor } from "@infra/security/cart-actor";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { attachCookies, handleApiError } from "@infra/security/request-meta";
import {
  addCartItemSchema,
  removeCartItemSchema,
  updateCartItemSchema,
} from "@infra/validation/cart.schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const services = createCartServices();
    const { actor } = await resolveCartActor(
      request,
      services.tokenService,
      services.isProduction,
      false,
    );

    const cart = await services.cartUseCases.getCart(actor);
    return NextResponse.json({ cart }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const services = createCartServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const body = addCartItemSchema.parse(await request.json());
    const { actor, newGuestCookie } = await resolveCartActor(
      request,
      services.tokenService,
      services.isProduction,
      true,
    );

    const cart = await services.cartUseCases.addItem(actor, body.variantId, body.quantity);
    const response = NextResponse.json({ cart }, { status: 200 });

    return newGuestCookie ? attachCookies(response, [newGuestCookie]) : response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const services = createCartServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const body = updateCartItemSchema.parse(await request.json());
    const { actor } = await resolveCartActor(
      request,
      services.tokenService,
      services.isProduction,
      false,
    );

    const cart = await services.cartUseCases.updateItemQuantity(
      actor,
      body.variantId,
      body.quantity,
    );

    return NextResponse.json({ cart }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const services = createCartServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const body = removeCartItemSchema.parse(await request.json());
    const { actor } = await resolveCartActor(
      request,
      services.tokenService,
      services.isProduction,
      false,
    );

    const cart = await services.cartUseCases.removeItem(actor, body.variantId);
    return NextResponse.json({ cart }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
