import { LoginUserUseCase } from "@core/application/use-cases/auth/login-user.use-case";
import {
  LogoutUseCase,
  RevokeAllSessionsUseCase,
} from "@core/application/use-cases/auth/logout.use-case";
import {
  RequestPasswordResetUseCase,
  ResetPasswordUseCase,
} from "@core/application/use-cases/auth/password-reset.use-case";
import { RefreshSessionUseCase } from "@core/application/use-cases/auth/refresh-session.use-case";
import { RegisterUserUseCase } from "@core/application/use-cases/auth/register-user.use-case";
import { ResendVerificationUseCase } from "@core/application/use-cases/auth/resend-verification.use-case";
import { VerifyEmailUseCase } from "@core/application/use-cases/auth/verify-email.use-case";
import { getRedisClient } from "@infra/cache/redis";
import { getServerEnv } from "@infra/config/env";
import { prisma } from "@infra/database/prisma";
import {
  PrismaAuditLogRepository,
  PrismaRefreshTokenRepository,
  PrismaUserRepository,
  PrismaVerificationTokenRepository,
} from "@infra/database/repositories/prisma-auth.repositories";
import { createEmailProvider } from "@infra/email/email-provider";
import { Argon2PasswordHasher } from "@infra/security/password-hasher";
import { RedisRateLimiter } from "@infra/security/rate-limiter";
import { CryptoTokenService } from "@infra/security/token-service";
import { CloudflareTurnstileVerifier } from "@infra/security/turnstile-verifier";

/**
 * Composition Root do módulo de Autenticação (Injeção de Dependências).
 * Desenvolvedor: Luis "BG"
 */
export function createAuthUseCases() {
  const env = getServerEnv();
  const expectedHostname =
    env.NODE_ENV === "production" ? new URL(env.APP_URL).hostname : undefined;

  const userRepo = new PrismaUserRepository(prisma);
  const verificationTokenRepo = new PrismaVerificationTokenRepository(prisma);
  const refreshTokenRepo = new PrismaRefreshTokenRepository(prisma);
  const auditLogRepo = new PrismaAuditLogRepository(prisma);

  const passwordHasher = new Argon2PasswordHasher();
  const tokenService = new CryptoTokenService(env.JWT_ACCESS_SECRET);
  const rateLimiter = new RedisRateLimiter(getRedisClient());
  const turnstileVerifier = new CloudflareTurnstileVerifier(env.TURNSTILE_SECRET_KEY);
  const emailProvider = createEmailProvider();

  return {
    env,
    isProduction: env.NODE_ENV === "production",
    userRepo,
    registerUser: new RegisterUserUseCase({
      userRepo,
      verificationTokenRepo,
      auditLogRepo,
      passwordHasher,
      tokenService,
      rateLimiter,
      turnstileVerifier,
      emailProvider,
      appUrl: env.APP_URL,
      expectedHostname,
    }),
    verifyEmail: new VerifyEmailUseCase({
      userRepo,
      verificationTokenRepo,
      auditLogRepo,
      tokenService,
    }),
    resendVerification: new ResendVerificationUseCase({
      userRepo,
      verificationTokenRepo,
      auditLogRepo,
      tokenService,
      rateLimiter,
      turnstileVerifier,
      emailProvider,
      appUrl: env.APP_URL,
      expectedHostname,
    }),
    loginUser: new LoginUserUseCase({
      userRepo,
      refreshTokenRepo,
      auditLogRepo,
      passwordHasher,
      tokenService,
      rateLimiter,
      turnstileVerifier,
      expectedHostname,
    }),
    refreshSession: new RefreshSessionUseCase({
      userRepo,
      refreshTokenRepo,
      auditLogRepo,
      tokenService,
    }),
    logout: new LogoutUseCase(refreshTokenRepo, tokenService),
    revokeAllSessions: new RevokeAllSessionsUseCase(refreshTokenRepo, auditLogRepo),
    requestPasswordReset: new RequestPasswordResetUseCase({
      userRepo,
      verificationTokenRepo,
      auditLogRepo,
      tokenService,
      rateLimiter,
      turnstileVerifier,
      emailProvider,
      appUrl: env.APP_URL,
      expectedHostname,
    }),
    resetPassword: new ResetPasswordUseCase({
      userRepo,
      verificationTokenRepo,
      refreshTokenRepo,
      auditLogRepo,
      passwordHasher,
      tokenService,
    }),
  };
}
