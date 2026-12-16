import type { PrismaClient } from "@prisma/client";
import type {
  CreateConsentLogInput,
  IConsentLogRepository,
} from "@core/application/ports/consent.ports";

export class PrismaConsentLogRepository implements IConsentLogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async create(
    input: CreateConsentLogInput,
  ): Promise<{ id: string; consentedAt: Date }> {
    const created = await this.prisma.consentLog.create({
      data: {
        userId: input.userId ?? null,
        anonymousId: input.anonymousId,
        necessary: true,
        preferences: input.preferences,
        analytics: input.analytics,
        marketing: input.marketing,
        policyVersion: input.policyVersion,
        ipHash: input.ipHash,
        userAgent: input.userAgent,
      },
      select: {
        id: true,
        consentedAt: true,
      },
    });

    return created;
  }
}
