import crypto from "node:crypto";
import type {
  AuditLogInput,
  AuthUserRecord,
  CreateRefreshTokenInput,
  CreateUserInput,
  IAuditLogRepository,
  IEmailProvider,
  IRefreshTokenRepository,
  IUserRepository,
  IVerificationTokenRepository,
  PasswordResetEmailPayload,
  RefreshTokenRecord,
  ReplaceVerificationTokenInput,
  RotateRefreshTokenInput,
  TokenPurpose,
  VerificationEmailPayload,
  VerificationTokenRecord,
} from "@core/application/ports/auth.ports";
import type {
  IPasswordHasher,
  ITurnstileVerifier,
  TurnstileVerificationInput,
  TurnstileVerificationResult,
} from "@core/application/ports/security.ports";

/**
 * Fakes determinísticos em memória para testes unitários ultrarrápidos (sem banco/rede).
 * Desenvolvedor: Luis "BG"
 */

export class InMemoryUserRepository implements IUserRepository {
  public readonly users = new Map<string, AuthUserRecord>();

  public async findByEmail(normalizedEmail: string): Promise<AuthUserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === normalizedEmail) {
        return { ...user };
      }
    }
    return null;
  }

  public async findById(userId: string): Promise<AuthUserRecord | null> {
    const user = this.users.get(userId);
    return user ? { ...user } : null;
  }

  public async create(input: CreateUserInput): Promise<AuthUserRecord> {
    const record: AuthUserRecord = {
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role ?? "CUSTOMER",
      emailVerified: null,
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: new Date(),
    };
    this.users.set(record.id, record);
    return { ...record };
  }

  public async markEmailVerified(userId: string, verifiedAt: Date): Promise<void> {
    const user = this.users.get(userId);
    if (user) {
      user.emailVerified = verifiedAt;
    }
  }

  public async updatePassword(userId: string, passwordHash: string): Promise<void> {
    const user = this.users.get(userId);
    if (user) {
      user.passwordHash = passwordHash;
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }
  }

  public async recordFailedLogin(
    userId: string,
    failedAttempts: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    const user = this.users.get(userId);
    if (user) {
      user.failedLoginAttempts = failedAttempts;
      user.lockedUntil = lockedUntil;
    }
  }

  public async resetLoginFailures(userId: string, lastLoginAt: Date): Promise<void> {
    const user = this.users.get(userId);
    if (user) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      user.lastLoginAt = lastLoginAt;
    }
  }
}

export class InMemoryVerificationTokenRepository implements IVerificationTokenRepository {
  public readonly tokens: VerificationTokenRecord[] = [];

  public async replaceActiveToken(
    input: ReplaceVerificationTokenInput,
  ): Promise<VerificationTokenRecord> {
    const now = new Date();
    for (const token of this.tokens) {
      if (
        token.userId === input.userId &&
        token.type === input.type &&
        token.usedAt === null &&
        token.revokedAt === null
      ) {
        token.revokedAt = now;
      }
    }

    const created: VerificationTokenRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      type: input.type,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      revokedAt: null,
    };

    this.tokens.push(created);
    return { ...created };
  }

  public async consumeValidToken(
    tokenHash: string,
    type: TokenPurpose,
    now: Date,
  ): Promise<VerificationTokenRecord | null> {
    const found = this.tokens.find(
      (token) =>
        token.tokenHash === tokenHash &&
        token.type === type &&
        token.usedAt === null &&
        token.revokedAt === null &&
        token.expiresAt.getTime() > now.getTime(),
    );

    if (!found) {
      return null;
    }

    found.usedAt = now;
    return { ...found };
  }
}

export class InMemoryRefreshTokenRepository implements IRefreshTokenRepository {
  public readonly tokens: RefreshTokenRecord[] = [];

  public async create(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord> {
    const created: RefreshTokenRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      familyId: input.familyId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
      replacedByTokenId: null,
      createdAt: new Date(),
    };
    this.tokens.push(created);
    return { ...created };
  }

  public async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const found = this.tokens.find((t) => t.tokenHash === tokenHash);
    return found ? { ...found } : null;
  }

  public async rotateToken(input: RotateRefreshTokenInput): Promise<RefreshTokenRecord | null> {
    const current = this.tokens.find(
      (t) =>
        t.id === input.currentTokenId &&
        t.revokedAt === null &&
        t.replacedByTokenId === null &&
        t.expiresAt.getTime() > input.now.getTime(),
    );

    if (!current) {
      return null;
    }

    const next: RefreshTokenRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      familyId: input.familyId,
      tokenHash: input.newTokenHash,
      expiresAt: input.newExpiresAt,
      revokedAt: null,
      replacedByTokenId: null,
      createdAt: input.now,
    };

    current.revokedAt = input.now;
    current.replacedByTokenId = next.id;
    this.tokens.push(next);
    return { ...next };
  }

  public async revokeFamily(familyId: string, revokedAt: Date): Promise<void> {
    for (const token of this.tokens) {
      if (token.familyId === familyId && token.revokedAt === null) {
        token.revokedAt = revokedAt;
      }
    }
  }

  public async revokeAllForUser(userId: string, revokedAt: Date): Promise<void> {
    for (const token of this.tokens) {
      if (token.userId === userId && token.revokedAt === null) {
        token.revokedAt = revokedAt;
      }
    }
  }

  public async revokeByHash(tokenHash: string, revokedAt: Date): Promise<void> {
    for (const token of this.tokens) {
      if (token.tokenHash === tokenHash && token.revokedAt === null) {
        token.revokedAt = revokedAt;
      }
    }
  }
}

export class InMemoryAuditLogRepository implements IAuditLogRepository {
  public readonly entries: AuditLogInput[] = [];

  public async log(input: AuditLogInput): Promise<void> {
    this.entries.push(input);
  }
}

export class FakeEmailProvider implements IEmailProvider {
  public readonly verificationEmails: VerificationEmailPayload[] = [];
  public readonly passwordResetEmails: PasswordResetEmailPayload[] = [];

  public async sendVerificationEmail(payload: VerificationEmailPayload): Promise<void> {
    this.verificationEmails.push(payload);
  }

  public async sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void> {
    this.passwordResetEmails.push(payload);
  }
}

export class FakeTurnstileVerifier implements ITurnstileVerifier {
  public readonly calls: TurnstileVerificationInput[] = [];
  public validToken = "valid-turnstile-token";

  public async verify(
    input: TurnstileVerificationInput,
  ): Promise<TurnstileVerificationResult> {
    this.calls.push(input);
    const ok = input.token === this.validToken;
    return {
      success: ok,
      errorCodes: ok ? [] : ["invalid-input-response"],
      action: input.expectedAction,
      hostname: input.expectedHostname,
    };
  }
}

export class FastTestPasswordHasher implements IPasswordHasher {
  public async hash(plainPassword: string): Promise<string> {
    return `hashed::${plainPassword}`;
  }

  public async verify(plainPassword: string, passwordHash: string): Promise<boolean> {
    return passwordHash === `hashed::${plainPassword}`;
  }
}

export function extractTokenFromUrl(url: string): string {
  const parsed = new URL(url);
  const token = parsed.searchParams.get("token");
  if (!token) {
    throw new Error(`Token não encontrado na URL: ${url}`);
  }
  return token;
}
