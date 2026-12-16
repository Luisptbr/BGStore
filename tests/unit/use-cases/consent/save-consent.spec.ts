import { describe, expect, it } from "vitest";
import {
  CURRENT_COOKIE_POLICY_VERSION,
  type CreateConsentLogInput,
  type IConsentLogRepository,
} from "@core/application/ports/consent.ports";
import { SaveConsentUseCase } from "@core/application/use-cases/consent/save-consent.use-case";
import { CryptoTokenService } from "@infra/security/token-service";

const TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

class InMemoryConsentLogRepo implements IConsentLogRepository {
  public readonly logs: CreateConsentLogInput[] = [];

  public async create(input: CreateConsentLogInput) {
    this.logs.push(input);
    return { id: `log-${this.logs.length}`, consentedAt: new Date() };
  }
}

describe("SaveConsentUseCase (LGPD)", () => {
  it("deve persistir consentimento com IP pseudonimizado (SHA-256) e necessary sempre true", async () => {
    const repo = new InMemoryConsentLogRepo();
    const tokenService = new CryptoTokenService(TEST_SECRET);
    const useCase = new SaveConsentUseCase(repo, tokenService);

    const result = await useCase.execute({
      preferences: true,
      analytics: false,
      marketing: false,
      ipAddress: "203.0.113.42",
      userAgent: "Mozilla/5.0",
    });

    expect(result.consent.necessary).toBe(true);
    expect(result.consent.policyVersion).toBe(CURRENT_COOKIE_POLICY_VERSION);
    expect(repo.logs).toHaveLength(1);
    expect(repo.logs[0]?.ipHash).toHaveLength(64);
    expect(repo.logs[0]?.ipHash).not.toContain("203.0.113.42");
  });

  it("deve reaproveitar anonymousId válido existente em atualizações de preferência", async () => {
    const repo = new InMemoryConsentLogRepo();
    const tokenService = new CryptoTokenService(TEST_SECRET);
    const useCase = new SaveConsentUseCase(repo, tokenService);

    const existingId = "123e4567-e89b-12d3-a456-426614174000";
    const result = await useCase.execute({
      existingAnonymousId: existingId,
      preferences: true,
      analytics: true,
      marketing: false,
    });

    expect(result.consent.anonymousId).toBe(existingId);
  });
});
