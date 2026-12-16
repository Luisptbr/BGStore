import { NextResponse, type NextRequest } from "next/server";
import { DomainError } from "@core/domain/errors/domain-error";
import { createCartServices } from "@infra/factories/cart.factory";
import { resolveCartActor } from "@infra/security/cart-actor";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { extractClientIp, handleApiError } from "@infra/security/request-meta";
import { validateCouponSchema } from "@infra/validation/cart.schemas";

export async function POST(request: NextRequest) {
  try {
    const services = createCartServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const body = validateCouponSchema.parse(await request.json());
    const { actor } = await resolveCartActor(
      request,
      services.tokenService,
      services.isProduction,
      false,
    );

    // Subtotal sempre recalculado a partir do carrinho real no banco (nunca aceito do frontend!)
    const cart = await services.cartUseCases.getCart(actor);
    if (cart.items.length === 0) {
      throw new DomainError(
        "Sua sacola está vazia. Adicione produtos antes de aplicar um cupom.",
        "EMPTY_CART",
        400,
      );
    }

    const coupon = await services.validateCoupon.execute({
      code: body.code,
      subtotalCents: cart.subtotalCents,
      userId: actor.userId ?? null,
      ipAddress: extractClientIp(request),
      turnstileToken: body.turnstileToken,
    });

    return NextResponse.json({ coupon }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
