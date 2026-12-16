import { NextResponse, type NextRequest } from "next/server";
import { DomainError } from "@core/domain/errors/domain-error";
import { createCheckoutServices } from "@infra/factories/checkout.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { handleApiError } from "@infra/security/request-meta";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const services = createCheckoutServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const session = await requireAuth(request, { checkDatabase: true });
    const { id } = await context.params;

    const deleted = await services.addressRepo.deleteForUser(id, session.userId);
    if (!deleted) {
      throw new DomainError("Endereço não encontrado.", "ADDRESS_NOT_FOUND", 404);
    }

    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
