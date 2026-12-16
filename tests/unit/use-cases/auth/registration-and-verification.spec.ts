import { describe, expect, it } from "vitest";
import { RegisterUserUseCase } from "@core/application/use-cases/auth/register-user.use-case";
import { ResendVerificationUseCase } from "@core/application/use-cases/auth/resend-verification.use-case";
import { VerifyEmailUseCase } from "@core/application/use-cases/auth/verify-email.use-case";
import {
  InvalidOrExpiredTokenError,
  RateLimitExceededError,
  TurnstileRequiredError,
  TurnstileVerificationFailedError,
} from "@core/domain/errors/auth-errors";
import { InMemoryRateLimiter } from "@infra/security/rate-limiter";
import { CryptoTokenService } from "@infra/security/token-service";
import {
  extractTokenFromUrl,
  FakeEmailProvider,
  FakeTurnstileVerifier,
  FastTestPasswordHasher,
  InMemoryAuditLogRepository,
  InMemoryUserRepository,
  InMemoryVerificationTokenRepository,
} from "@tests/fakes/auth.fakes";

const TEST_JWT_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("Fluxo de Cadastro, Verificação de E-mail e Ciclo de Tokens", () => {
  function setup(initialMs = 1_750_000_000_000) {
    let nowMs = initialMs;
    const nowProvider = () => new Date(nowMs);
    const advanceMinutes = (minutes: number) => {
      nowMs += minutes * 60 * 1000;
    };

    const userRepo = new InMemoryUserRepository();
    const verificationTokenRepo = new InMemoryVerificationTokenRepository();
    const auditLogRepo = new InMemoryAuditLogRepository();
    const passwordHasher = new FastTestPasswordHasher();
    const tokenService = new CryptoTokenService(TEST_JWT_SECRET);
    const rateLimiter = new InMemoryRateLimiter(() => nowMs);
    const turnstileVerifier = new FakeTurnstileVerifier();
    const emailProvider = new FakeEmailProvider();

    const registerUser = new RegisterUserUseCase({
      userRepo,
      verificationTokenRepo,
      auditLogRepo,
      passwordHasher,
      tokenService,
      rateLimiter,
      turnstileVerifier,
      emailProvider,
      appUrl: "http://localhost:3000",
      nowProvider,
    });

    const verifyEmail = new VerifyEmailUseCase({
      userRepo,
      verificationTokenRepo,
      auditLogRepo,
      tokenService,
      nowProvider,
    });

    const resendVerification = new ResendVerificationUseCase({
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

    return {
      userRepo,
      verificationTokenRepo,
      emailProvider,
      turnstileVerifier,
      registerUser,
      verifyEmail,
      resendVerification,
      advanceMinutes,
    };
  }

  it("deve exigir Cloudflare Turnstile válido no cadastro", async () => {
    const { registerUser } = setup();

    await expect(
      registerUser.execute({
        name: 'Luis "BG"',
        email: "luis@chatubastore.com.br",
        password: "Chatuba#Drop2026",
        turnstileToken: "",
        ipAddress: "10.0.0.1",
      }),
    ).rejects.toThrow(TurnstileRequiredError);

    await expect(
      registerUser.execute({
        name: 'Luis "BG"',
        email: "luis@chatubastore.com.br",
        password: "Chatuba#Drop2026",
        turnstileToken: "token-falso",
        ipAddress: "10.0.0.1",
      }),
    ).rejects.toThrow(TurnstileVerificationFailedError);
  });

  it("deve criar usuário com emailVerified=null, salvar apenas hash e garantir uso único do token", async () => {
    const { registerUser, verifyEmail, userRepo, verificationTokenRepo, emailProvider } = setup();

    await registerUser.execute({
      name: 'Luis "BG"',
      email: "Luis@ChatubaStore.com.br",
      password: "Chatuba#Drop2026",
      turnstileToken: "valid-turnstile-token",
      ipAddress: "10.0.0.1",
    });

    const user = await userRepo.findByEmail("luis@chatubastore.com.br");
    expect(user).not.toBeNull();
    expect(user?.emailVerified).toBeNull();
    expect(emailProvider.verificationEmails).toHaveLength(1);

    const rawToken = extractTokenFromUrl(emailProvider.verificationEmails[0]!.verificationUrl);

    // Garante que o banco nunca armazena o token em texto puro
    expect(verificationTokenRepo.tokens[0]?.tokenHash).not.toBe(rawToken);
    expect(verificationTokenRepo.tokens[0]?.tokenHash).toHaveLength(64);

    // Primeiro uso confirma o e-mail
    await verifyEmail.execute({ rawToken });
    const verifiedUser = await userRepo.findByEmail("luis@chatubastore.com.br");
    expect(verifiedUser?.emailVerified).toBeInstanceOf(Date);

    // Segundo uso do mesmo token DEVE falhar (uso único)
    await expect(verifyEmail.execute({ rawToken })).rejects.toThrow(InvalidOrExpiredTokenError);
  });

  it("deve rejeitar token de verificação expirado após 1 hora", async () => {
    const { registerUser, verifyEmail, emailProvider, advanceMinutes } = setup();

    await registerUser.execute({
      name: "Cliente Drop",
      email: "cliente@chatubastore.com.br",
      password: "Chatuba#Drop2026",
      turnstileToken: "valid-turnstile-token",
      ipAddress: "10.0.0.2",
    });

    const rawToken = extractTokenFromUrl(emailProvider.verificationEmails[0]!.verificationUrl);

    advanceMinutes(61);

    await expect(verifyEmail.execute({ rawToken })).rejects.toThrow(InvalidOrExpiredTokenError);
  });

  it("deve revogar tokens anteriores ao solicitar reenvio e aplicar cooldown de 60s", async () => {
    const { registerUser, resendVerification, verifyEmail, emailProvider, advanceMinutes } =
      setup();

    await registerUser.execute({
      name: "Cliente Drop",
      email: "drop@chatubastore.com.br",
      password: "Chatuba#Drop2026",
      turnstileToken: "valid-turnstile-token",
      ipAddress: "10.0.0.3",
    });

    const firstToken = extractTokenFromUrl(emailProvider.verificationEmails[0]!.verificationUrl);

    await resendVerification.execute({
      email: "drop@chatubastore.com.br",
      turnstileToken: "valid-turnstile-token",
      ipAddress: "10.0.0.3",
    });

    const secondToken = extractTokenFromUrl(emailProvider.verificationEmails[1]!.verificationUrl);

    // Token antigo foi revogado automaticamente
    await expect(verifyEmail.execute({ rawToken: firstToken })).rejects.toThrow(
      InvalidOrExpiredTokenError,
    );

    // Cooldown de 60s impede spam de reenvio imediato
    await expect(
      resendVerification.execute({
        email: "drop@chatubastore.com.br",
        turnstileToken: "valid-turnstile-token",
        ipAddress: "10.0.0.3",
      }),
    ).rejects.toThrow(RateLimitExceededError);

    // Novo token funciona normalmente
    advanceMinutes(2);
    await expect(verifyEmail.execute({ rawToken: secondToken })).resolves.toMatchObject({
      verifiedAt: expect.any(Date),
    });
  });
});
