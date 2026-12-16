import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  AuditLogInput,
  AuthUserRecord,
  CreateRefreshTokenInput,
  CreateUserInput,
  IAuditLogRepository,
  IRefreshTokenRepository,
  IUserRepository,
  IVerificationTokenRepository,
  RefreshTokenRecord,
  ReplaceVerificationTokenInput,
  RotateRefreshTokenInput,
  TokenPurpose,
  VerificationTokenRecord,
} from "@core/application/ports/auth.ports";

/**
 * Repositórios Prisma para o módulo de Autenticação e Auditoria.
 * Todas as operações críticas de token utilizam transações atômicas no PostgreSQL.
 * Desenvolvedor: Luis "BG"
 */

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async findByEmail(normalizedEmail: string): Promise<AuthUserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    return user ? this.toRecord(user) : null;
  }

  public async findById(userId: string): Promise<AuthUserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    return user ? this.toRecord(user) : null;
  }

  public async create(input: CreateUserInput): Promise<AuthUserRecord> {
    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: input.passwordHash,
        role: input.role ?? "CUSTOMER",
        emailVerified: null,
        isActive: true,
      },
    });

    return this.toRecord(user);
  }

  public async markEmailVerified(userId: string, verifiedAt: Date): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { emailVerified: verifiedAt },
    });
  }

  public async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  }

  public async recordFailedLogin(
    userId: string,
    failedAttempts: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: failedAttempts,
        lockedUntil,
      },
    });
  }

  public async resetLoginFailures(userId: string, lastLoginAt: Date): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt,
      },
    });
  }

  private toRecord(user: {
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    role: "CUSTOMER" | "ADMIN";
    emailVerified: Date | null;
    isActive: boolean;
    failedLoginAttempts: number;
    lockedUntil: Date | null;
    lastLoginAt: Date | null;
    createdAt: Date;
  }): AuthUserRecord {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      passwordHash: user.passwordHash,
      role: user.role,
      emailVerified: user.emailVerified,
      isActive: user.isActive,
      failedLoginAttempts: user.failedLoginAttempts,
      lockedUntil: user.lockedUntil,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }
}

export class PrismaVerificationTokenRepository implements IVerificationTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async replaceActiveToken(
    input: ReplaceVerificationTokenInput,
  ): Promise<VerificationTokenRecord> {
    const now = new Date();

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.updateMany({
        where: {
          userId: input.userId,
          type: input.type,
          usedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      return tx.verificationToken.create({
        data: {
          userId: input.userId,
          type: input.type,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
        },
      });
    });

    return {
      id: created.id,
      userId: created.userId,
      type: created.type,
      tokenHash: created.tokenHash,
      expiresAt: created.expiresAt,
      usedAt: created.usedAt,
      revokedAt: created.revokedAt,
    };
  }

  public async consumeValidToken(
    tokenHash: string,
    type: TokenPurpose,
    now: Date,
  ): Promise<VerificationTokenRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.verificationToken.updateMany({
        where: {
          tokenHash,
          type,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (updated.count !== 1) {
        return null;
      }

      const token = await tx.verificationToken.findUnique({
        where: { tokenHash },
      });

      if (!token) {
        return null;
      }

      return {
        id: token.id,
        userId: token.userId,
        type: token.type,
        tokenHash: token.tokenHash,
        expiresAt: token.expiresAt,
        usedAt: token.usedAt,
        revokedAt: token.revokedAt,
      };
    });
  }
}

export class PrismaRefreshTokenRepository implements IRefreshTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async create(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord> {
    const token = await this.prisma.refreshToken.create({
      data: {
        userId: input.userId,
        familyId: input.familyId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      },
    });

    return this.toRecord(token);
  }

  public async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    return token ? this.toRecord(token) : null;
  }

  public async rotateToken(input: RotateRefreshTokenInput): Promise<RefreshTokenRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const newToken = await tx.refreshToken.create({
        data: {
          userId: input.userId,
          familyId: input.familyId,
          tokenHash: input.newTokenHash,
          expiresAt: input.newExpiresAt,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
        },
      });

      const updated = await tx.refreshToken.updateMany({
        where: {
          id: input.currentTokenId,
          revokedAt: null,
          replacedByTokenId: null,
          expiresAt: { gt: input.now },
        },
        data: {
          revokedAt: input.now,
          replacedByTokenId: newToken.id,
        },
      });

      if (updated.count !== 1) {
        await tx.refreshToken.delete({ where: { id: newToken.id } });
        return null;
      }

      return this.toRecord(newToken);
    });
  }

  public async revokeFamily(familyId: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        familyId,
        revokedAt: null,
      },
      data: { revokedAt },
    });
  }

  public async revokeAllForUser(userId: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: { revokedAt },
    });
  }

  public async revokeByHash(tokenHash: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: { revokedAt },
    });
  }

  private toRecord(token: {
    id: string;
    userId: string;
    familyId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedByTokenId: string | null;
    createdAt: Date;
  }): RefreshTokenRecord {
    return {
      id: token.id,
      userId: token.userId,
      familyId: token.familyId,
      tokenHash: token.tokenHash,
      expiresAt: token.expiresAt,
      revokedAt: token.revokedAt,
      replacedByTokenId: token.replacedByTokenId,
      createdAt: token.createdAt,
    };
  }
}

export class PrismaAuditLogRepository implements IAuditLogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async log(input: AuditLogInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: (input.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
        ipAddress: input.ipAddress,
      },
    });
  }
}
