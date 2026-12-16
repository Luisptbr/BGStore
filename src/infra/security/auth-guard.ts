import type { NextRequest } from "next/server";
import type { AccessTokenPayload, AuthRole } from "@core/application/ports/security.ports";
import {
  EmailNotVerifiedError,
  ForbiddenError,
  UnauthorizedError,
} from "@core/domain/errors/auth-errors";
import { getServerEnv } from "@infra/config/env";
import { prisma } from "@infra/database/prisma";
import { getCookieNames } from "@infra/security/cookie-manager";
import { CryptoTokenService } from "@infra/security/token-service";

export interface RequireAuthOptions {
  requiredRole?: AuthRole;
  checkDatabase?: boolean;
}

export interface AuthenticatedContext {
  userId: string;
  role: AuthRole;
  sessionFamilyId: string;
  emailVerified: true;
}

/**
 * Guard Zero Trust para Route Handlers e Server Actions.
 * Nunca confia apenas no Middleware: revalida assinatura JWT, emailVerified e (em rotas críticas)
 * o estado atualizado do usuário diretamente no PostgreSQL.
 * Desenvolvedor: Luis "BG"
 */
export async function requireAuth(
  request: NextRequest,
  options: RequireAuthOptions = {},
): Promise<AuthenticatedContext> {
  const env = getServerEnv();
  const isProduction = env.NODE_ENV === "production";
  const cookieNames = getCookieNames(isProduction);
  const accessToken = request.cookies.get(cookieNames.accessToken)?.value;

  if (!accessToken) {
    throw new UnauthorizedError();
  }

  const tokenService = new CryptoTokenService(env.JWT_ACCESS_SECRET);
  const payload: AccessTokenPayload | null = await tokenService.verifyAccessToken(accessToken);

  if (!payload) {
    throw new UnauthorizedError("Sessão inválida ou expirada.");
  }

  if (payload.emailVerified !== true) {
    throw new EmailNotVerifiedError();
  }

  if (options.requiredRole && payload.role !== options.requiredRole) {
    throw new ForbiddenError();
  }

  if (options.checkDatabase) {
    const dbUser = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        emailVerified: true,
        isActive: true,
      },
    });

    if (!dbUser || !dbUser.isActive) {
      throw new UnauthorizedError("Conta inativa ou inexistente.");
    }

    if (!dbUser.emailVerified) {
      throw new EmailNotVerifiedError();
    }

    if (options.requiredRole && dbUser.role !== options.requiredRole) {
      throw new ForbiddenError();
    }

    return {
      userId: dbUser.id,
      role: dbUser.role,
      sessionFamilyId: payload.sid,
      emailVerified: true,
    };
  }

  return {
    userId: payload.sub,
    role: payload.role,
    sessionFamilyId: payload.sid,
    emailVerified: true,
  };
}
