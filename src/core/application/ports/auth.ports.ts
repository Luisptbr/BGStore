import type { AuthRole } from "@core/application/ports/security.ports";

/**
 * Ports (Contratos) de persistência e comunicação para o módulo de Autenticação.
 * Mantém a camada Application 100% desacoplada do Prisma e de provedores externos.
 * Desenvolvedor: Luis "BG"
 */

export type TokenPurpose = "EMAIL_VERIFICATION" | "PASSWORD_RESET";

export interface AuthUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: AuthRole;
  emailVerified: Date | null;
  isActive: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role?: AuthRole;
}

export interface IUserRepository {
  findByEmail(normalizedEmail: string): Promise<AuthUserRecord | null>;
  findById(userId: string): Promise<AuthUserRecord | null>;
  create(input: CreateUserInput): Promise<AuthUserRecord>;
  markEmailVerified(userId: string, verifiedAt: Date): Promise<void>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
  recordFailedLogin(
    userId: string,
    failedAttempts: number,
    lockedUntil: Date | null,
  ): Promise<void>;
  resetLoginFailures(userId: string, lastLoginAt: Date): Promise<void>;
}

export interface VerificationTokenRecord {
  id: string;
  userId: string;
  type: TokenPurpose;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
}

export interface ReplaceVerificationTokenInput {
  userId: string;
  type: TokenPurpose;
  tokenHash: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface IVerificationTokenRepository {
  /**
   * Revoga todos os tokens ativos anteriores daquele usuário+tipo e cria o novo atomicamente.
   */
  replaceActiveToken(input: ReplaceVerificationTokenInput): Promise<VerificationTokenRecord>;

  /**
   * Consome o token atomicamente somente se não foi usado, não foi revogado e não expirou.
   * Retorna null caso já tenha sido usado/revogado/expirado (proteção contra race condition).
   */
  consumeValidToken(
    tokenHash: string,
    type: TokenPurpose,
    now: Date,
  ): Promise<VerificationTokenRecord | null>;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenId: string | null;
  createdAt: Date;
}

export interface CreateRefreshTokenInput {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface RotateRefreshTokenInput {
  currentTokenId: string;
  userId: string;
  familyId: string;
  newTokenHash: string;
  newExpiresAt: Date;
  now: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface IRefreshTokenRepository {
  create(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord>;
  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  rotateToken(input: RotateRefreshTokenInput): Promise<RefreshTokenRecord | null>;
  revokeFamily(familyId: string, revokedAt: Date): Promise<void>;
  revokeAllForUser(userId: string, revokedAt: Date): Promise<void>;
  revokeByHash(tokenHash: string, revokedAt: Date): Promise<void>;
}

export interface AuditLogInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

export interface IAuditLogRepository {
  log(input: AuditLogInput): Promise<void>;
}

export interface VerificationEmailPayload {
  to: string;
  name: string;
  verificationUrl: string;
  expiresInMinutes: number;
}

export interface PasswordResetEmailPayload {
  to: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface IEmailProvider {
  sendVerificationEmail(payload: VerificationEmailPayload): Promise<void>;
  sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void>;
}
