import { NextResponse, type NextRequest } from "next/server";
import { createAuthUseCases } from "@infra/factories/auth.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { handleApiError } from "@infra/security/request-meta";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, { checkDatabase: true });
    const auth = createAuthUseCases();
    const user = await auth.userRepo.findById(session.userId);

    if (!user) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Usuário não encontrado." } },
        { status: 401 },
      );
    }

    return NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          emailVerified: user.emailVerified,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
