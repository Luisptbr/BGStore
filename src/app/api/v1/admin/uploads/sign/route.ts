import { NextResponse, type NextRequest } from "next/server";
import { createAdminServices } from "@infra/factories/admin.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { handleApiError } from "@infra/security/request-meta";
import { adminSignUploadSchema } from "@infra/validation/admin.schemas";

/**
 * Gera assinatura criptográfica temporária para upload direto e autenticado ao Cloudinary.
 * Nunca expõe CLOUDINARY_API_SECRET no navegador.
 * Desenvolvedor: Luis "BG"
 */
export async function POST(request: NextRequest) {
  try {
    const services = createAdminServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    await requireAuth(request, {
      requiredRole: "ADMIN",
      checkDatabase: true,
    });

    const body = adminSignUploadSchema.parse(await request.json());
    const signed = services.cloudinary.signUpload({
      folder: body.folder,
      timestamp: Math.floor(Date.now() / 1000),
      publicId: body.publicId,
    });

    return NextResponse.json({ upload: signed }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
