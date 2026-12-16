import type {
  IAuditLogRepository,
  IRefreshTokenRepository,
  IUserRepository,
} from "@core/application/ports/auth.ports";
import type { ITokenService } from "@core/application/ports/security.ports";
import {
  EmailNotVerifiedError,
  TokenReuseDetectedError,
  UnauthorizedError,
} from "@core/domain/errors/auth-errors";
import {
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
} from "@infra/security/cookie-manager";

export interface RefreshSessionInput {
  rawRefreshToken: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface RefreshSessionOutput {
  accessToken: string;
  rawRefreshToken: string;
}

export interface RefreshSessionDeps {
  userRepo: IUserRepository;
  refreshTokenRepo: IRefreshTokenRepository;
  auditLogRepo: IAuditLogRepository;
  tokenService: ITokenService;
  nowProvider?: () => Date;
}

/**
 * Refresh Token Rotation com detecção de reuso (Token Theft Detection).
 * Se um token já revogado/substituído for reapresentado, revoga toda a família de sessões.
 * Desenvolvedor: Luis "BG"
 */
export class RefreshSessionUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: RefreshSessionDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: RefreshSessionInput): Promise<RefreshSessionOutput> {
    const raw = input.rawRefreshToken.trim();
    if (!raw) {
      throw new UnauthorizedError("Sessão ausente.");
    }

    const now = this.nowProvider();
    const tokenHash = this.deps.tokenService.hashOpaqueToken(raw);
    const current = await this.deps.refreshTokenRepo.findByHash(tokenHash);

    if (!current) {
      throw new UnauthorizedError("Sessão inválida.");
    }

    // Reuso detectado: token já substituído ou revogado anteriormente
    if (current.revokedAt !== null || current.replacedByTokenId !== null) {
      await this.deps.refreshTokenRepo.revokeFamily(current.familyId, now);
      await this.deps.auditLogRepo.log({
        actorId: current.userId,
        action: "REFRESH_TOKEN_REUSE_DETECTED",
        entityType: "RefreshToken",
        entityId: current.id,
        metadata: { familyId: current.familyId },
        ipAddress: input.ipAddress,
      });

      throw new TokenReuseDetectedError();
    }

    if (current.expiresAt.getTime() <= now.getTime()) {
      await this.deps.refreshTokenRepo.revokeByHash(tokenHash, now);
      throw new UnauthorizedError("Sessão expirada.");
    }

    const user = await this.deps.userRepo.findById(current.userId);
    if (!user || !user.isActive) {
      await this.deps.refreshTokenRepo.revokeFamily(current.familyId, now);
      throw new UnauthorizedError("Conta indisponível.");
    }

    if (!user.emailVerified) {
      await this.deps.refreshTokenRepo.revokeFamily(current.familyId, now);
      throw new EmailNotVerifiedError();
    }

    const { rawToken: nextRawRefreshToken, tokenHash: nextRefreshHash } =
      this.deps.tokenService.generateOpaqueToken(32);

    const nextExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_MAX_AGE_SECONDS * 1000);

    const rotated = await this.deps.refreshTokenRepo.rotateToken({
      currentTokenId: current.id,
      userId: user.id,
      familyId: current.familyId,
      newTokenHash: nextRefreshHash,
      newExpiresAt: nextExpiresAt,
      now,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    // Se falhar por condição de corrida (duas requisições simultâneas com o mesmo RT)
    if (!rotated) {
      await this.deps.refreshTokenRepo.revokeFamily(current.familyId, now);
      await this.deps.auditLogRepo.log({
        actorId: current.userId,
        action: "REFRESH_TOKEN_CONCURRENT_REUSE",
        entityType: "RefreshToken",
        entityId: current.id,
        metadata: { familyId: current.familyId },
        ipAddress: input.ipAddress,
      });

      throw new TokenReuseDetectedError();
    }

    const accessToken = await this.deps.tokenService.signAccessToken(
      {
        sub: user.id,
        role: user.role,
        emailVerified: true,
        sid: rotated.familyId,
      },
      ACCESS_TOKEN_MAX_AGE_SECONDS,
    );

    return {
      accessToken,
      rawRefreshToken: nextRawRefreshToken,
    };
  }
}
