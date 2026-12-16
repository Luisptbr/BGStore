import { describe, expect, it } from "vitest";
import { LoginUserUseCase } from "@core/application/use-cases/auth/login-user.use-case";
import {
  RequestPasswordResetUseCase,
  ResetPasswordUseCase,
} from "@core/application/use-cases/auth/password-reset.use-case";
import { InvalidOrExpiredTokenError } from "@core/domain/errors/auth-errors";
import { InMemoryRateLimiter } from "@infra/security/rate-limiter";
import { CryptoTokenService } from "@infra/security/token-service";
import {
  extractTokenFromUrl,
  FakeEmailProvider,
  FakeTurnstileVerifier,
  FastTestPasswordHasher,
  InMemoryAuditLogRepository,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
  InMemoryVerificationTokenRepository,
} from "@tests/fakes/auth.fakes";

const TEST_JWT_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("Fluxo de Recuperação e Redefinição de Senha", () => {
  function setup() {
    let nowMs = 1_750_000_000_000;
    const nowProvider = () => new Date(nowMs);

    const userRepo = new InMemoryUserRepository();
    const verificationTokenRepo = new InMemoryVerificationTokenRepository();
    const refreshTokenRepo = new InMemoryRefreshTokenRepository();
    const auditLogRepo = new InMemoryAuditLogRepository();
    const passwordHasher = new FastTestPasswordHasher();
    const tokenService = new CryptoTokenService(TEST_JWT_SECRET);
    const rateLimiter = new InMemoryRateLimiter(() => nowMs);
    const turnstileVerifier = new FakeTurnstileVerifier();
    const emailProvider = new FakeEmailProvider();

    const loginUser = new LoginUserUseCase({
      userRepo,
      refreshTokenRepo,
      auditLogRepo,
      passwordHasher,
      tokenService,
      rateLimiter,
      turnstileVerifier,
      nowProvider,
    });

    const requestReset = new RequestPasswordResetUseCase({
      userRepo,
      verificationTokenRepo,
      auditLogRepo,
      tokenService,
      rateLimiter,
      turnstileVerifier,
      emailProvider,
      appUrl: "http://localhost:3000",
      nowProvider,
    });

    const resetPassword = new ResetPasswordUseCase({
      userRepo,
      verificationTokenRepo,
      refreshTokenRepo,
      auditLogRepo,
      passwordHasher,
      tokenService,
      nowProvider,
    });

    return {
      userRepo,
      refreshTokenRepo,
      passwordHasher,
      emailProvider,
      loginUser,
      requestReset,
      resetPassword,
      advanceMinutes: (minutes: number) => {
        nowMs += minutes * 60 * 1000;
      },
    };
  }

  it("deve redefinir senha uma única vez, revogar todas as sessões ativas e expirar em 15 minutos", async () => {
    const {
      userRepo,
      refreshTokenRepo,
      passwordHasher,
      emailProvider,
      loginUser,
      requestReset,
      resetPassword,
      advanceMinutes,
    } = setup();

    const user = await userRepo.create({
      name: 'Luis "BG"',
      email: "reset@chatubastore.com.br",
      passwordHash: await passwordHasher.hash("SenhaAntiga#2026"),
    });
    await userRepo.markEmailVerified(user.id, new Date());

    // Usuário possui sessão ativa antes de redefinir a senha
    await loginUser.execute({
      email: "reset@chatubastore.com.br",
      password: "SenhaAntiga#2026",
      ipAddress: "10.0.0.1",
    });
    expect(refreshTokenRepo.tokens).toHaveLength(1);
    expect(refreshTokenRepo.tokens[0]?.revokedAt).toBeNull();

    // Solicita 1º token, depois 2º token -> 1º deve ser revogado
    await requestReset.execute({
      email: "reset@chatubastore.com.br",
      turnstileToken: "valid-turnstile-token",
      ipAddress: "10.0.0.1",
    });
    const firstToken = extractTokenFromUrl(emailProvider.passwordResetEmails[0]!.resetUrl);

    await requestReset.execute({
      email: "reset@chatubastore.com.br",
      turnstileToken: "valid-turnstile-token",
      ipAddress: "10.0.0.1",
    });
    const secondToken = extractTokenFromUrl(emailProvider.passwordResetEmails[1]!.resetUrl);

    await expect(
      resetPassword.execute({
        rawToken: firstToken,
        newPassword: "NovaSenha#2026!",
      }),
    ).rejects.toThrow(InvalidOrExpiredTokenError);

    // 2º token funciona dentro dos 15 minutos
    advanceMinutes(10);
    await resetPassword.execute({
      rawToken: secondToken,
      newPassword: "NovaSenha#2026!",
    });

    // Todas as sessões anteriores devem estar revogadas
    expect(refreshTokenRepo.tokens.every((token) => token.revokedAt !== null)).toBe(true);

    // Reutilizar o mesmo token deve falhar
    await expect(
      resetPassword.execute({
        rawToken: secondToken,
        newPassword: "OutraSenha#2026!",
      }),
    ).rejects.toThrow(InvalidOrExpiredTokenError);

    // Novo token expirado (> 15 min) deve falhar
    await requestReset.execute({
      email: "reset@chatubastore.com.br",
      turnstileToken: "valid-turnstile-token",
      ipAddress: "10.0.0.1",
    });
    const expiredToken = extractTokenFromUrl(emailProvider.passwordResetEmails[2]!.resetUrl);
    advanceMinutes(16);

    await expect(
      resetPassword.execute({
        rawToken: expiredToken,
        newPassword: "OutraSenha#2026!",
      }),
    ).rejects.toThrow(InvalidOrExpiredTokenError);
  });
});
