import { NextResponse, type NextRequest } from "next/server";
import { createAdminServices } from "@infra/factories/admin.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { extractClientIp, handleApiError } from "@infra/security/request-meta";
import { adminUpdateProductSchema } from "@infra/validation/admin.schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const services = createAdminServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const session = await requireAuth(request, {
      requiredRole: "ADMIN",
      checkDatabase: true,
    });
    const { id } = await context.params;
    const body = adminUpdateProductSchema.parse(await request.json());

    await services.adminUseCases.updateProduct(
      {
        userId: session.userId,
        role: session.role,
        emailVerified: session.emailVerified,
        ipAddress: extractClientIp(request),
      },
      id,
      body,
    );

    return NextResponse.json({ updated: true }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const services = createAdminServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const session = await requireAuth(request, {
      requiredRole: "ADMIN",
      checkDatabase: true,
    });
    const { id } = await context.params;

    await services.adminUseCases.deleteProduct(
      {
        userId: session.userId,
        role: session.role,
        emailVerified: session.emailVerified,
        ipAddress: extractClientIp(request),
      },
      id,
    );

    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
