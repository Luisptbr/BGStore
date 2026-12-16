import crypto from "node:crypto";
import {
  CURRENT_COOKIE_POLICY_VERSION,
  type ConsentPreferences,
  type IConsentLogRepository,
} from "@core/application/ports/consent.ports";
import type { ITokenService } from "@core/application/ports/security.ports";

export interface SaveConsentInput {
  userId?: string | null;
  existingAnonymousId?: string;
  preferences: boolean;
  analytics: boolean;
  marketing: boolean;
  ipAddress?: string;
  userAgent?: string;
}

export interface SaveConsentOutput {
  logId: string;
  consent: ConsentPreferences;
}

/**
 * Registra consentimento LGPD em banco auditável (com IP pseudonimizado via SHA-256)
 * mantendo cookies estritamente necessários sempre ativos.
 * Desenvolvedor: Luis "BG"
 */
export class SaveConsentUseCase {
  constructor(
    private readonly consentRepo: IConsentLogRepository,
    private readonly tokenService: ITokenService,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public async execute(input: SaveConsentInput): Promise<SaveConsentOutput> {
    const anonymousId =
      input.existingAnonymousId && /^[a-f0-9-]{16,64}$/i.test(input.existingAnonymousId)
        ? input.existingAnonymousId
        : crypto.randomUUID();

    const ipHash = input.ipAddress
      ? this.tokenService.hashOpaqueToken(input.ipAddress)
      : undefined;

    const now = this.nowProvider();

    const saved = await this.consentRepo.create({
      userId: input.userId ?? null,
      anonymousId,
      necessary: true,
      preferences: input.preferences,
      analytics: input.analytics,
      marketing: input.marketing,
      policyVersion: CURRENT_COOKIE_POLICY_VERSION,
      ipHash,
      userAgent: input.userAgent,
    });

    return {
      logId: saved.id,
      consent: {
        necessary: true,
        preferences: input.preferences,
        analytics: input.analytics,
        marketing: input.marketing,
        policyVersion: CURRENT_COOKIE_POLICY_VERSION,
        anonymousId,
        updatedAt: now.toISOString(),
      },
    };
  }
}
