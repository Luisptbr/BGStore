import { describe, expect, it } from "vitest";
import { LoginUserUseCase } from "@core/application/use-cases/auth/login-user.use-case";
import { RefreshSessionUseCase } from "@core/application/use-cases/auth/refresh-session.use-case";
import {
  AccountLockedError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  TokenReuseDetectedError,
  TurnstileRequiredError,
} from "@core/domain/errors/auth-errors";
import { InMemoryRateLimiter } from "@infra/security/rate-limiter";
import { CryptoTokenService } from "@infra/security/token-service";
import {
  FakeTurnstileVerifier,
  FastTestPasswordHasher,
  InMemoryAuditLogRepository,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
} from "@tests/fakes/auth.fakes";

const TEST_JWT_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("Login Condicional Anti-Bot, Bloqueio Não Verificado e Refresh Token Rotation", () => {
  function setup() {
    let nowMs = 1_750_000_000_000;
    const nowProvider = () => new Date(nowMs);

    const userRepo = new InMemoryUserRepository();
    const refreshTokenRepo = new InMemoryRefreshTokenRepository();
    const auditLogRepo = new InMemoryAuditLogRepository();
    const passwordHasher = new FastTestPasswordHasher();
    const tokenService = new CryptoTokenService(TEST_JWT_SECRET);
    const rateLimiter = new InMemoryRateLimiter(() => nowMs);
    const turnstileVerifier = new FakeTurnstileVerifier();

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

    const refreshSession = new RefreshSessionUseCase({
      userRepo,
      refreshTokenRepo,
      auditLogRepo,
      tokenService,
      nowProvider,
    });

    return {
      userRepo,
      refreshTokenRepo,
      auditLogRepo,
      passwordHasher,
      tokenService,
      loginUser,
      refreshSession,
      advanceMs: (ms: number) => {
        nowMs += ms;
      },
    };
  }

  it("deve bloquear login e NÃO criar sessão enquanto emailVerified for null", async () => {
    const { userRepo, refreshTokenRepo, passwordHasher, loginUser } = setup();

    await userRepo.create({
      name: "Sem Verificação",
      email: "pendente@chatubastore.com.br",
      passwordHash: await passwordHasher.hash("Chatuba#2026!"),
    });

    await expect(
      loginUser.execute({
        email: "pendente@chatubastore.com.br",
        password: "Chatuba#2026!",
        ipAddress: "10.0.0.10",
      }),
    ).rejects.toThrow(EmailNotVerifiedError);

    expect(refreshTokenRepo.tokens).toHaveLength(0);
  });

  it("deve ativar Turnstile condicionalmente após 3 falhas de login no mesmo IP/e-mail", async () => {
    const { userRepo, passwordHasher, loginUser } = setup();

    const user = await userRepo.create({
      name: 'Luis "BG"',
      email: "luis@chatubastore.com.br",
      passwordHash: await passwordHasher.hash("Chatuba#2026!"),
    });
    await userRepo.markEmailVerified(user.id, new Date());

    // 3 falhas consecutivas disparam o limiar de risco
    for (let i = 0; i < 3; i += 1) {
      await expect(
        loginUser.execute({
          email: "luis@chatubastore.com.br",
          password: "SenhaErrada#123",
          ipAddress: "10.0.0.20",
        }),
      ).rejects.toThrow(InvalidCredentialsError);
    }

    // 4ª tentativa sem Turnstile é bloqueada mesmo com a senha correta
    await expect(
      loginUser.execute({
        email: "luis@chatubastore.com.br",
        password: "Chatuba#2026!",
        ipAddress: "10.0.0.20",
      }),
    ).rejects.toThrow(TurnstileRequiredError);

    // Com Turnstile válido, o login é liberado
    const session = await loginUser.execute({
      email: "luis@chatubastore.com.br",
      password: "Chatuba#2026!",
      turnstileToken: "valid-turnstile-token",
      ipAddress: "10.0.0.20",
    });

    expect(session.accessToken).toBeTruthy();
    expect(session.rawRefreshToken).toBeTruthy();
  });

  it("deve aplicar lockout temporário após 10 falhas consecutivas na mesma conta", async () => {
    const { userRepo, passwordHasher, loginUser } = setup();

    const user = await userRepo.create({
      name: "Alvo Brute Force",
      email: "alvo@chatubastore.com.br",
      passwordHash: await passwordHasher.hash("Chatuba#2026!"),
    });
    await userRepo.markEmailVerified(user.id, new Date());

    for (let i = 0; i < 10; i += 1) {
      await expect(
        loginUser.execute({
          email: "alvo@chatubastore.com.br",
          password: "Errada#Password1",
          turnstileToken: "valid-turnstile-token",
          ipAddress: `10.0.1.${i + 1}`,
        }),
      ).rejects.toThrow(InvalidCredentialsError);
    }

    await expect(
      loginUser.execute({
        email: "alvo@chatubastore.com.br",
        password: "Chatuba#2026!",
        turnstileToken: "valid-turnstile-token",
        ipAddress: "10.0.1.99",
      }),
    ).rejects.toThrow(AccountLockedError);
  });

  it("deve rotacionar Refresh Token e revogar toda a família caso um token antigo seja reutilizado", async () => {
    const { userRepo, refreshTokenRepo, auditLogRepo, passwordHasher, loginUser, refreshSession } =
      setup();

    const user = await userRepo.create({
      name: 'Luis "BG"',
      email: "sessao@chatubastore.com.br",
      passwordHash: await passwordHasher.hash("Chatuba#2026!"),
    });
    await userRepo.markEmailVerified(user.id, new Date());

    const initial = await loginUser.execute({
      email: "sessao@chatubastore.com.br",
      password: "Chatuba#2026!",
      ipAddress: "10.0.0.50",
    });

    // Rotação legítima: gera RT2 e marca RT1 como substituído
    const rotated = await refreshSession.execute({
      rawRefreshToken: initial.rawRefreshToken,
      ipAddress: "10.0.0.50",
    });

    expect(rotated.rawRefreshToken).not.toBe(initial.rawRefreshToken);

    // Atacante tenta reutilizar RT1 roubado -> detecção de reuso revoga toda a família!
    await expect(
      refreshSession.execute({
        rawRefreshToken: initial.rawRefreshToken,
        ipAddress: "198.51.100.99",
      }),
    ).rejects.toThrow(TokenReuseDetectedError);

    expect(refreshTokenRepo.tokens.every((token) => token.revokedAt !== null)).toBe(true);
    expect(
      auditLogRepo.entries.some((entry) => entry.action === "REFRESH_TOKEN_REUSE_DETECTED"),
    ).toBe(true);

    // Consequentemente, RT2 também não funciona mais (família inteira encerrada)
    await expect(
      refreshSession.execute({
        rawRefreshToken: rotated.rawRefreshToken,
        ipAddress: "10.0.0.50",
      }),
    ).rejects.toThrow(TokenReuseDetectedError);
  });
});
