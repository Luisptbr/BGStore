import type {
  IAuditLogRepository,
  IEmailProvider,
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
  RateLimitExceededError,
  TurnstileRequiredError,
  TurnstileVerificationFailedError,
} from "@core/domain/errors/auth-errors";
import { DomainError } from "@core/domain/errors/domain-error";
import { Email } from "@core/domain/value-objects/email";
import { Password } from "@core/domain/value-objects/password";
import { RATE_LIMIT_POLICIES } from "@infra/security/rate-limiter";

const EMAIL_VERIFICATION_TTL_MINUTES = 60;

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
  turnstileToken: string;
  ipAddress: string;
  userAgent?: string;
}

export interface RegisterUserOutput {
  message: string;
  requiresEmailVerification: true;
}

export interface RegisterUserDeps {
  userRepo: IUserRepository;
  verificationTokenRepo: IVerificationTokenRepository;
  auditLogRepo: IAuditLogRepository;
  passwordHasher: IPasswordHasher;
  tokenService: ITokenService;
  rateLimiter: IRateLimiter;
  turnstileVerifier: ITurnstileVerifier;
  emailProvider: IEmailProvider;
  appUrl: string;
  expectedHostname?: string;
  nowProvider?: () => Date;
}

/**
 * Cadastro com verificação obrigatória de e-mail, Turnstile obrigatório e proteção contra User Enumeration.
 * Desenvolvedor: Luis "BG"
 */
export class RegisterUserUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: RegisterUserDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: RegisterUserInput): Promise<RegisterUserOutput> {
    const rateCheck = await this.deps.rateLimiter.consume(
      `register:ip:${input.ipAddress}`,
      RATE_LIMIT_POLICIES.registerPerIp.limit,
      RATE_LIMIT_POLICIES.registerPerIp.windowSeconds,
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
      expectedAction: "register",
      expectedHostname: this.deps.expectedHostname,
    });

    if (!captcha.success) {
      throw new TurnstileVerificationFailedError();
    }

    const cleanName = input.name.trim();
    if (cleanName.length < 2 || cleanName.length > 120) {
      throw new DomainError("Nome deve ter entre 2 e 120 caracteres.", "INVALID_NAME");
    }

    const email = Email.create(input.email);
    const password = Password.create(input.password);
    const passwordHash = await this.deps.passwordHasher.hash(password.value);

    const existing = await this.deps.userRepo.findByEmail(email.value);

    if (existing) {
      // Se já estiver verificado, não revela existência (anti-enumeration)
      if (existing.emailVerified) {
        return {
          message:
            "Se os dados informados estiverem corretos, enviamos um link de confirmação para o seu e-mail.",
          requiresEmailVerification: true,
        };
      }

      // Conta ainda não verificada: reenvia novo link revogando tokens antigos sem alterar a senha
      await this.issueVerificationEmail(existing.id, existing.email, existing.name, input);

      return {
        message:
          "Se os dados informados estiverem corretos, enviamos um link de confirmação para o seu e-mail.",
        requiresEmailVerification: true,
      };
    }

    const createdUser = await this.deps.userRepo.create({
      name: cleanName,
      email: email.value,
      passwordHash,
      role: "CUSTOMER",
    });

    await this.issueVerificationEmail(createdUser.id, createdUser.email, createdUser.name, input);

    await this.deps.auditLogRepo.log({
      actorId: createdUser.id,
      action: "USER_REGISTERED",
      entityType: "User",
      entityId: createdUser.id,
      ipAddress: input.ipAddress,
    });

    return {
      message:
        "Se os dados informados estiverem corretos, enviamos um link de confirmação para o seu e-mail.",
      requiresEmailVerification: true,
    };
  }

  private async issueVerificationEmail(
    userId: string,
    email: string,
    name: string,
    input: RegisterUserInput,
  ): Promise<void> {
    const now = this.nowProvider();
    const expiresAt = new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MINUTES * 60 * 1000);
    const { rawToken, tokenHash } = this.deps.tokenService.generateOpaqueToken(32);

    await this.deps.verificationTokenRepo.replaceActiveToken({
      userId,
      type: "EMAIL_VERIFICATION",
      tokenHash,
      expiresAt,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    const verificationUrl = `${this.deps.appUrl.replace(/\/$/, "")}/verificar-email?token=${encodeURIComponent(rawToken)}`;

    await this.deps.emailProvider.sendVerificationEmail({
      to: email,
      name,
      verificationUrl,
      expiresInMinutes: EMAIL_VERIFICATION_TTL_MINUTES,
    });
  }
}
