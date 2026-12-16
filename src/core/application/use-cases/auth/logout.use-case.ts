import type {
  IAuditLogRepository,
  IRefreshTokenRepository,
} from "@core/application/ports/auth.ports";
import type { ITokenService } from "@core/application/ports/security.ports";

/**
 * Encerramento da sessão atual ou revogação global de todas as sessões do usuário.
 * Desenvolvedor: Luis "BG"
 */
export class LogoutUseCase {
  constructor(
    private readonly refreshTokenRepo: IRefreshTokenRepository,
    private readonly tokenService: ITokenService,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public async execute(rawRefreshToken?: string): Promise<void> {
    if (!rawRefreshToken?.trim()) {
      return;
    }

    const tokenHash = this.tokenService.hashOpaqueToken(rawRefreshToken.trim());
    await this.refreshTokenRepo.revokeByHash(tokenHash, this.nowProvider());
  }
}

export class RevokeAllSessionsUseCase {
  constructor(
    private readonly refreshTokenRepo: IRefreshTokenRepository,
    private readonly auditLogRepo: IAuditLogRepository,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public async execute(userId: string, ipAddress?: string): Promise<void> {
    await this.refreshTokenRepo.revokeAllForUser(userId, this.nowProvider());

    await this.auditLogRepo.log({
      actorId: userId,
      action: "ALL_SESSIONS_REVOKED",
      entityType: "User",
      entityId: userId,
      ipAddress,
    });
  }
}
