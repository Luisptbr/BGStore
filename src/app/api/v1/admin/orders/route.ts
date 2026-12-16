import { NextResponse, type NextRequest } from "next/server";
import type { OrderStatusValue } from "@core/application/ports/checkout.ports";
import { createAdminServices } from "@infra/factories/admin.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { extractClientIp, handleApiError } from "@infra/security/request-meta";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set<OrderStatusValue>([
  "PENDING_PAYMENT",
  "PAID",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
  "EXPIRED",
]);

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, {
      requiredRole: "ADMIN",
      checkDatabase: true,
    });

    const rawStatus = request.nextUrl.searchParams.get("status")?.toUpperCase() as
      | OrderStatusValue
      | undefined;
    const statusFilter = rawStatus && VALID_STATUSES.has(rawStatus) ? rawStatus : undefined;

    const services = createAdminServices();
    const orders = await services.adminUseCases.listOrders(
      {
        userId: session.userId,
        role: session.role,
        emailVerified: session.emailVerified,
        ipAddress: extractClientIp(request),
      },
      statusFilter,
    );

    return NextResponse.json({ orders }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
