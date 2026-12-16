import { describe, expect, it } from "vitest";
import {
  LogoutUseCase,
  RevokeAllSessionsUseCase,
} from "@core/application/use-cases/auth/logout.use-case";
import { CryptoTokenService } from "@infra/security/token-service";
import {
  InMemoryAuditLogRepository,
  InMemoryRefreshTokenRepository,
} from "@tests/fakes/auth.fakes";

const TEST_JWT_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("Logout e Revogação Global de Sessões", () => {
  it("deve revogar apenas o Refresh Token da sessão atual no Logout", async () => {
    const refreshRepo = new InMemoryRefreshTokenRepository();
    const tokenService = new CryptoTokenService(TEST_JWT_SECRET);
    const logout = new LogoutUseCase(refreshRepo, tokenService);

    const tokenA = tokenService.generateOpaqueToken(32);
    const tokenB = tokenService.generateOpaqueToken(32);

    await refreshRepo.create({
      userId: "user-1",
      familyId: "fam-a",
      tokenHash: tokenA.tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await refreshRepo.create({
      userId: "user-1",
      familyId: "fam-b",
      tokenHash: tokenB.tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    });

    await logout.execute(tokenA.rawToken);

    expect((await refreshRepo.findByHash(tokenA.tokenHash))?.revokedAt).toBeInstanceOf(Date);
    expect((await refreshRepo.findByHash(tokenB.tokenHash))?.revokedAt).toBeNull();
  });

  it("deve revogar todas as sessões ativas do usuário e registrar auditoria", async () => {
    const refreshRepo = new InMemoryRefreshTokenRepository();
    const auditRepo = new InMemoryAuditLogRepository();
    const tokenService = new CryptoTokenService(TEST_JWT_SECRET);
    const revokeAll = new RevokeAllSessionsUseCase(refreshRepo, auditRepo);

    const tokenA = tokenService.generateOpaqueToken(32);
    const tokenB = tokenService.generateOpaqueToken(32);

    await refreshRepo.create({
      userId: "user-1",
      familyId: "fam-a",
      tokenHash: tokenA.tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await refreshRepo.create({
      userId: "user-1",
      familyId: "fam-b",
      tokenHash: tokenB.tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    });

    await revokeAll.execute("user-1", "10.0.0.1");

    expect(refreshRepo.tokens.every((token) => token.revokedAt !== null)).toBe(true);
    expect(auditRepo.entries).toHaveLength(1);
    expect(auditRepo.entries[0]?.action).toBe("ALL_SESSIONS_REVOKED");
  });
});
