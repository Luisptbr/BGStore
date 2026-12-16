import type {
  IAuditLogRepository,
  IEmailProvider,
  IUserRepository,
  IVerificationTokenRepository,
} from "@core/application/ports/auth.ports";
import type {
  IRateLimiter,
  ITokenService,
  ITurnstileVerifier,
} from "@core/application/ports/security.ports";
import {
  RateLimitExceededError,
  TurnstileRequiredError,
  TurnstileVerificationFailedError,
} from "@core/domain/errors/auth-errors";
import { Email } from "@core/domain/value-objects/email";
import { RATE_LIMIT_POLICIES } from "@infra/security/rate-limiter";

const EMAIL_VERIFICATION_TTL_MINUTES = 60;

export interface ResendVerificationInput {
  email: string;
  turnstileToken: string;
  ipAddress: string;
  userAgent?: string;
}

export interface ResendVerificationOutput {
  message: string;
}

export interface ResendVerificationDeps {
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
 * Reenvia link de confirmação de e-mail com Turnstile obrigatório, cooldown de 60s
 * e revogação automática de todos os tokens anteriores do usuário.
 * Desenvolvedor: Luis "BG"
 */
export class ResendVerificationUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: ResendVerificationDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: ResendVerificationInput): Promise<ResendVerificationOutput> {
    const ipLimit = await this.deps.rateLimiter.consume(
      `resend:ip:${input.ipAddress}`,
      RATE_LIMIT_POLICIES.resendVerificationPerIp.limit,
      RATE_LIMIT_POLICIES.resendVerificationPerIp.windowSeconds,
    );

    if (!ipLimit.allowed) {
      throw new RateLimitExceededError(ipLimit.retryAfterSeconds);
    }

    if (!input.turnstileToken?.trim()) {
      throw new TurnstileRequiredError();
    }

    const captcha = await this.deps.turnstileVerifier.verify({
      token: input.turnstileToken,
      remoteIp: input.ipAddress,
      expectedAction: "resend-verification",
      expectedHostname: this.deps.expectedHostname,
    });

    if (!captcha.success) {
      throw new TurnstileVerificationFailedError();
    }

    const email = Email.create(input.email);
    const emailHash = this.deps.tokenService.hashOpaqueToken(email.value);

    const emailCooldown = await this.deps.rateLimiter.consume(
      `resend:email:${emailHash}`,
      RATE_LIMIT_POLICIES.resendCooldownPerEmail.limit,
      RATE_LIMIT_POLICIES.resendCooldownPerEmail.windowSeconds,
    );

    if (!emailCooldown.allowed) {
      throw new RateLimitExceededError(emailCooldown.retryAfterSeconds);
    }

    const user = await this.deps.userRepo.findByEmail(email.value);

    if (user && user.isActive && !user.emailVerified) {
      const now = this.nowProvider();
      const expiresAt = new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MINUTES * 60 * 1000);
      const { rawToken, tokenHash } = this.deps.tokenService.generateOpaqueToken(32);

      await this.deps.verificationTokenRepo.replaceActiveToken({
        userId: user.id,
        type: "EMAIL_VERIFICATION",
        tokenHash,
        expiresAt,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });

      const verificationUrl = `${this.deps.appUrl.replace(/\/$/, "")}/verificar-email?token=${encodeURIComponent(rawToken)}`;

      await this.deps.emailProvider.sendVerificationEmail({
        to: user.email,
        name: user.name,
        verificationUrl,
        expiresInMinutes: EMAIL_VERIFICATION_TTL_MINUTES,
      });

      await this.deps.auditLogRepo.log({
        actorId: user.id,
        action: "EMAIL_VERIFICATION_RESENT",
        entityType: "User",
        entityId: user.id,
        ipAddress: input.ipAddress,
      });
    }

    return {
      message:
        "Se existir uma conta pendente de ativação para este e-mail, enviamos um novo link de confirmação.",
    };
  }
}
