import type {
  IAuditLogRepository,
  IUserRepository,
  IVerificationTokenRepository,
} from "@core/application/ports/auth.ports";
import type { ITokenService } from "@core/application/ports/security.ports";
import { InvalidOrExpiredTokenError } from "@core/domain/errors/auth-errors";

export interface VerifyEmailInput {
  rawToken: string;
  ipAddress?: string;
}

export interface VerifyEmailOutput {
  message: string;
  verifiedAt: Date;
}

export interface VerifyEmailDeps {
  userRepo: IUserRepository;
  verificationTokenRepo: IVerificationTokenRepository;
  auditLogRepo: IAuditLogRepository;
  tokenService: ITokenService;
  nowProvider?: () => Date;
}

/**
 * Confirma o e-mail do usuário consumindo atomicamente um token de uso único (SHA-256).
 * Desenvolvedor: Luis "BG"
 */
export class VerifyEmailUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: VerifyEmailDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: VerifyEmailInput): Promise<VerifyEmailOutput> {
    const sanitizedToken = input.rawToken.trim();

    if (sanitizedToken.length < 16) {
      throw new InvalidOrExpiredTokenError();
    }

    const now = this.nowProvider();
    const tokenHash = this.deps.tokenService.hashOpaqueToken(sanitizedToken);

    const consumedToken = await this.deps.verificationTokenRepo.consumeValidToken(
      tokenHash,
      "EMAIL_VERIFICATION",
      now,
    );

    if (!consumedToken) {
      throw new InvalidOrExpiredTokenError();
    }

    await this.deps.userRepo.markEmailVerified(consumedToken.userId, now);

    await this.deps.auditLogRepo.log({
      actorId: consumedToken.userId,
      action: "EMAIL_VERIFIED",
      entityType: "User",
      entityId: consumedToken.userId,
      ipAddress: input.ipAddress,
    });

    return {
      message: "E-mail confirmado com sucesso! Agora você já pode fazer login na Chatuba Store.",
      verifiedAt: now,
    };
  }
}
