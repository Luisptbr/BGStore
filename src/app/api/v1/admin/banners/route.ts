import { NextResponse, type NextRequest } from "next/server";
import { createAdminServices } from "@infra/factories/admin.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { extractClientIp, handleApiError } from "@infra/security/request-meta";
import { adminCreateBannerSchema } from "@infra/validation/admin.schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, {
      requiredRole: "ADMIN",
      checkDatabase: true,
    });
    const services = createAdminServices();
    const banners = await services.adminUseCases.listBanners({
      userId: session.userId,
      role: session.role,
      emailVerified: session.emailVerified,
      ipAddress: extractClientIp(request),
    });

    return NextResponse.json({ banners }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const services = createAdminServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    const session = await requireAuth(request, {
      requiredRole: "ADMIN",
      checkDatabase: true,
    });
    const body = adminCreateBannerSchema.parse(await request.json());

    const banner = await services.adminUseCases.createBanner(
      {
        userId: session.userId,
        role: session.role,
        emailVerified: session.emailVerified,
        ipAddress: extractClientIp(request),
      },
      body,
    );

    return NextResponse.json({ banner }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
