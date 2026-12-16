import type {
  IAuditLogRepository,
  IEmailProvider,
  IRefreshTokenRepository,
  IUserRepository,
  IVerificationTokenRepository,
} from "@core/application/ports/auth.ports";
import type {
  IPasswordHasher,
  IRateLimiter,
  ITokenService,
  ITurnstileVerifier,
} from "@core/application/ports/security.ports";
import {
  InvalidOrExpiredTokenError,
  RateLimitExceededError,
  TurnstileRequiredError,
  TurnstileVerificationFailedError,
} from "@core/domain/errors/auth-errors";
import { Email } from "@core/domain/value-objects/email";
import { Password } from "@core/domain/value-objects/password";
import { RATE_LIMIT_POLICIES } from "@infra/security/rate-limiter";

const PASSWORD_RESET_TTL_MINUTES = 15;

export interface RequestPasswordResetInput {
  email: string;
  turnstileToken: string;
  ipAddress: string;
  userAgent?: string;
}

export interface RequestPasswordResetDeps {
  userRepo: IUserRepository;
  verificationTokenRepo: IVerificationTokenRepository;
  auditLogRepo: IAuditLogRepository;
  tokenService: ITokenService;
  rateLimiter: IRateLimiter;
  turnstileVerifier: ITurnstileVerifier;
  emailProvider: IEmailProvider;
  appUrl: string;
  expectedHostname?: string;
  nowProvider?: () => Date;
}

/**
 * Solicita redefinição de senha (Turnstile obrigatório, expiração curta de 15 min, revoga tokens antigos).
 * Desenvolvedor: Luis "BG"
 */
export class RequestPasswordResetUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: RequestPasswordResetDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: RequestPasswordResetInput): Promise<{ message: string }> {
    const rateCheck = await this.deps.rateLimiter.consume(
      `forgot-password:ip:${input.ipAddress}`,
      RATE_LIMIT_POLICIES.forgotPasswordPerIp.limit,
      RATE_LIMIT_POLICIES.forgotPasswordPerIp.windowSeconds,
    );

    if (!rateCheck.allowed) {
      throw new RateLimitExceededError(rateCheck.retryAfterSeconds);
    }

    if (!input.turnstileToken?.trim()) {
      throw new TurnstileRequiredError();
    }

    const captcha = await this.deps.turnstileVerifier.verify({
      token: input.turnstileToken,
      remoteIp: input.ipAddress,
      expectedAction: "forgot-password",
      expectedHostname: this.deps.expectedHostname,
    });

    if (!captcha.success) {
      throw new TurnstileVerificationFailedError();
    }

    const email = Email.create(input.email);
    const user = await this.deps.userRepo.findByEmail(email.value);

    if (user && user.isActive) {
      const now = this.nowProvider();
      const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000);
      const { rawToken, tokenHash } = this.deps.tokenService.generateOpaqueToken(32);

      await this.deps.verificationTokenRepo.replaceActiveToken({
        userId: user.id,
        type: "PASSWORD_RESET",
        tokenHash,
        expiresAt,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });

      const resetUrl = `${this.deps.appUrl.replace(/\/$/, "")}/recuperar-senha?token=${encodeURIComponent(rawToken)}`;

      await this.deps.emailProvider.sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
        expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
      });

      await this.deps.auditLogRepo.log({
        actorId: user.id,
        action: "PASSWORD_RESET_REQUESTED",
        entityType: "User",
        entityId: user.id,
        ipAddress: input.ipAddress,
      });
    }

    return {
      message:
        "Se o e-mail estiver cadastrado, enviamos instruções de recuperação válidas por 15 minutos.",
    };
  }
}

export interface ResetPasswordInput {
  rawToken: string;
  newPassword: string;
  ipAddress?: string;
}

export interface ResetPasswordDeps {
  userRepo: IUserRepository;
  verificationTokenRepo: IVerificationTokenRepository;
  refreshTokenRepo: IRefreshTokenRepository;
  auditLogRepo: IAuditLogRepository;
  passwordHasher: IPasswordHasher;
  tokenService: ITokenService;
  nowProvider?: () => Date;
}

/**
 * Redefine a senha consumindo token de uso único e revogando todas as sessões ativas do usuário.
 */
export class ResetPasswordUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: ResetPasswordDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: ResetPasswordInput): Promise<{ message: string }> {
    const sanitizedToken = input.rawToken.trim();
    if (sanitizedToken.length < 16) {
      throw new InvalidOrExpiredTokenError();
    }

    const password = Password.create(input.newPassword);
    const now = this.nowProvider();
    const tokenHash = this.deps.tokenService.hashOpaqueToken(sanitizedToken);

    const consumed = await this.deps.verificationTokenRepo.consumeValidToken(
      tokenHash,
      "PASSWORD_RESET",
      now,
    );

    if (!consumed) {
      throw new InvalidOrExpiredTokenError();
    }

    const newHash = await this.deps.passwordHasher.hash(password.value);

    await Promise.all([
      this.deps.userRepo.updatePassword(consumed.userId, newHash),
      this.deps.refreshTokenRepo.revokeAllForUser(consumed.userId, now),
    ]);

    await this.deps.auditLogRepo.log({
      actorId: consumed.userId,
      action: "PASSWORD_RESET_COMPLETED",
      entityType: "User",
      entityId: consumed.userId,
      ipAddress: input.ipAddress,
    });

    return {
      message: "Senha redefinida com sucesso! Todas as sessões anteriores foram encerradas.",
    };
  }
}
