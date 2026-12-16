import crypto from "node:crypto";
import type {
  IAuditLogRepository,
  IRefreshTokenRepository,
  IUserRepository,
} from "@core/application/ports/auth.ports";
import type {
  AuthRole,
  IPasswordHasher,
  IRateLimiter,
  ITokenService,
  ITurnstileVerifier,
} from "@core/application/ports/security.ports";
import {
  AccountLockedError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  RateLimitExceededError,
  TurnstileRequiredError,
  TurnstileVerificationFailedError,
} from "@core/domain/errors/auth-errors";
import { Email } from "@core/domain/value-objects/email";
import {
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
} from "@infra/security/cookie-manager";
import { RATE_LIMIT_POLICIES, RISK_THRESHOLDS } from "@infra/security/rate-limiter";

const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const DUMMY_ARGON2_HASH =
  "$argon2id$v=19$m=65536,t=3,p=1$Y2hhdHViYXN0b3JlZHVtbXk$w9x1c3RvbWR1bW15aGFzaGZvcnRpbWluZ3Byb3RlY3Rpb24";

export interface LoginUserInput {
  email: string;
  password: string;
  turnstileToken?: string;
  ipAddress: string;
  userAgent?: string;
}

export interface LoginUserOutput {
  accessToken: string;
  rawRefreshToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: AuthRole;
  };
}

export interface LoginUserDeps {
  userRepo: IUserRepository;
  refreshTokenRepo: IRefreshTokenRepository;
  auditLogRepo: IAuditLogRepository;
  passwordHasher: IPasswordHasher;
  tokenService: ITokenService;
  rateLimiter: IRateLimiter;
  turnstileVerifier: ITurnstileVerifier;
  expectedHostname?: string;
  nowProvider?: () => Date;
}

/**
 * Login com:
 *  - Rate limiting distribuído por IP
 *  - Ativação condicional do Cloudflare Turnstile após X falhas no IP ou e-mail
 *  - Lockout temporário após tentativas excessivas
 *  - Bloqueio estrito enquanto emailVerified === null (não emite sessão)
 *  - Emissão de Access Token curto (JWT) + Refresh Token opaco com familyId
 * Desenvolvedor: Luis "BG"
 */
export class LoginUserUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: LoginUserDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: LoginUserInput): Promise<LoginUserOutput> {
    const rateCheck = await this.deps.rateLimiter.consume(
      `login:ip:${input.ipAddress}`,
      RATE_LIMIT_POLICIES.loginPerIp.limit,
      RATE_LIMIT_POLICIES.loginPerIp.windowSeconds,
    );

    if (!rateCheck.allowed) {
      throw new RateLimitExceededError(rateCheck.retryAfterSeconds);
    }

    const email = Email.create(input.email);
    const emailHash = this.deps.tokenService.hashOpaqueToken(email.value);

    const ipRiskKey = `login:ip:${input.ipAddress}`;
    const emailRiskKey = `login:email:${emailHash}`;

    const [ipFailures, emailFailures] = await Promise.all([
      this.deps.rateLimiter.getRiskCount(ipRiskKey),
      this.deps.rateLimiter.getRiskCount(emailRiskKey),
    ]);

    const requiresCaptcha =
      ipFailures >= RISK_THRESHOLDS.loginCaptchaAfterFailures ||
      emailFailures >= RISK_THRESHOLDS.loginCaptchaAfterFailures;

    if (requiresCaptcha) {
      if (!input.turnstileToken?.trim()) {
        throw new TurnstileRequiredError();
      }

      const captcha = await this.deps.turnstileVerifier.verify({
        token: input.turnstileToken,
        remoteIp: input.ipAddress,
        expectedAction: "login",
        expectedHostname: this.deps.expectedHostname,
      });

      if (!captcha.success) {
        throw new TurnstileVerificationFailedError();
      }
    }

    const now = this.nowProvider();
    const user = await this.deps.userRepo.findByEmail(email.value);

    if (!user) {
      // Mitigação de timing attack para não revelar se o e-mail existe
      await this.deps.passwordHasher.verify(input.password, DUMMY_ARGON2_HASH);
      await this.incrementLoginRisk(ipRiskKey, emailRiskKey);
      throw new InvalidCredentialsError();
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
      const remainingSeconds = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000),
      );
      throw new AccountLockedError(remainingSeconds);
    }

    const passwordValid = await this.deps.passwordHasher.verify(
      input.password,
      user.passwordHash,
    );

    if (!passwordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= RISK_THRESHOLDS.loginLockoutAfterFailures;
      const lockedUntil = shouldLock ? new Date(now.getTime() + LOCKOUT_DURATION_MS) : null;

      await Promise.all([
        this.deps.userRepo.recordFailedLogin(user.id, nextAttempts, lockedUntil),
        this.incrementLoginRisk(ipRiskKey, emailRiskKey),
      ]);

      await this.deps.auditLogRepo.log({
        actorId: user.id,
        action: shouldLock ? "LOGIN_ACCOUNT_LOCKED" : "LOGIN_FAILED",
        entityType: "User",
        entityId: user.id,
        metadata: { failedAttempts: nextAttempts },
        ipAddress: input.ipAddress,
      });

      throw new InvalidCredentialsError();
    }

    if (!user.isActive) {
      throw new InvalidCredentialsError();
    }

    // Requisito obrigatório: bloqueio total de sessão enquanto emailVerified === null
    if (!user.emailVerified) {
      await this.deps.auditLogRepo.log({
        actorId: user.id,
        action: "LOGIN_BLOCKED_UNVERIFIED_EMAIL",
        entityType: "User",
        entityId: user.id,
        ipAddress: input.ipAddress,
      });

      throw new EmailNotVerifiedError();
    }

    await Promise.all([
      this.deps.userRepo.resetLoginFailures(user.id, now),
      this.deps.rateLimiter.resetRiskCounter(ipRiskKey),
      this.deps.rateLimiter.resetRiskCounter(emailRiskKey),
    ]);

    const familyId = crypto.randomUUID();
    const { rawToken: rawRefreshToken, tokenHash: refreshTokenHash } =
      this.deps.tokenService.generateOpaqueToken(32);

    const refreshExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_MAX_AGE_SECONDS * 1000);

    const refreshRecord = await this.deps.refreshTokenRepo.create({
      userId: user.id,
      familyId,
      tokenHash: refreshTokenHash,
      expiresAt: refreshExpiresAt,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    const accessToken = await this.deps.tokenService.signAccessToken(
      {
        sub: user.id,
        role: user.role,
        emailVerified: true,
        sid: refreshRecord.familyId,
      },
      ACCESS_TOKEN_MAX_AGE_SECONDS,
    );

    await this.deps.auditLogRepo.log({
      actorId: user.id,
      action: "LOGIN_SUCCESS",
      entityType: "User",
      entityId: user.id,
      metadata: { familyId },
      ipAddress: input.ipAddress,
    });

    return {
      accessToken,
      rawRefreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  private async incrementLoginRisk(ipRiskKey: string, emailRiskKey: string): Promise<void> {
    await Promise.all([
      this.deps.rateLimiter.incrementRiskCounter(
        ipRiskKey,
        RISK_THRESHOLDS.loginRiskWindowSeconds,
      ),
      this.deps.rateLimiter.incrementRiskCounter(
        emailRiskKey,
        RISK_THRESHOLDS.loginRiskWindowSeconds,
      ),
    ]);
  }
}
