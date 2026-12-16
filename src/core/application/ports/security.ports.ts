/**
 * Ports (Interfaces) da camada de segurança — Inversão de Dependência (Clean Architecture).
 * Desenvolvedor: Luis "BG"
 */

export type AuthRole = "CUSTOMER" | "ADMIN";

export interface AccessTokenPayload {
  sub: string;
  role: AuthRole;
  emailVerified: true;
  sid: string;
}

export interface GeneratedOpaqueToken {
  rawToken: string;
  tokenHash: string;
}

export interface IPasswordHasher {
  hash(plainPassword: string): Promise<string>;
  verify(plainPassword: string, passwordHash: string): Promise<boolean>;
}

export interface ITokenService {
  generateOpaqueToken(byteLength?: number): GeneratedOpaqueToken;
  hashOpaqueToken(rawToken: string): string;
  signAccessToken(payload: AccessTokenPayload, ttlSeconds?: number): Promise<string>;
  verifyAccessToken(token: string): Promise<AccessTokenPayload | null>;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface IRateLimiter {
  consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
  incrementRiskCounter(key: string, ttlSeconds: number): Promise<number>;
  getRiskCount(key: string): Promise<number>;
  resetRiskCounter(key: string): Promise<void>;
}

export interface TurnstileVerificationInput {
  token: string;
  remoteIp?: string;
  expectedAction?: string;
  expectedHostname?: string;
}

export interface TurnstileVerificationResult {
  success: boolean;
  errorCodes: string[];
  action?: string;
  hostname?: string;
}

export interface ITurnstileVerifier {
  verify(input: TurnstileVerificationInput): Promise<TurnstileVerificationResult>;
}

export interface IPiiCryptoService {
  hashWithPepper(value: string): string;
  encrypt(plaintext: string): string;
  decrypt(ciphertext: string): string;
}
