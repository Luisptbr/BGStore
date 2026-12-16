import { NextResponse, type NextRequest } from "next/server";
import { createAdminServices } from "@infra/factories/admin.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { extractClientIp, handleApiError } from "@infra/security/request-meta";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, {
      requiredRole: "ADMIN",
      checkDatabase: true,
    });
    const services = createAdminServices();
    const metrics = await services.adminUseCases.getDashboardMetrics({
      userId: session.userId,
      role: session.role,
      emailVerified: session.emailVerified,
      ipAddress: extractClientIp(request),
    });

    return NextResponse.json({ metrics }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
