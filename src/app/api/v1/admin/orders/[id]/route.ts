import { NextResponse, type NextRequest } from "next/server";
import { createAdminServices } from "@infra/factories/admin.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { extractClientIp, handleApiError } from "@infra/security/request-meta";
import { adminUpdateOrderSchema } from "@infra/validation/admin.schemas";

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
    const body = adminUpdateOrderSchema.parse(await request.json());

    await services.adminUseCases.updateOrderFulfillment(
      {
        userId: session.userId,
        role: session.role,
        emailVerified: session.emailVerified,
        ipAddress: extractClientIp(request),
      },
      {
        orderId: id,
        status: body.status,
        trackingCode: body.trackingCode,
      },
    );

    return NextResponse.json({ updated: true }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
