/**
 * Contratos de persistência de Consentimento de Cookies (LGPD).
 * Desenvolvedor: Luis "BG"
 */

export const CURRENT_COOKIE_POLICY_VERSION = "2026.1";

export interface ConsentPreferences {
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  marketing: boolean;
  policyVersion: string;
  anonymousId: string;
  updatedAt: string;
}

export interface CreateConsentLogInput {
  userId?: string | null;
  anonymousId: string;
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  marketing: boolean;
  policyVersion: string;
  ipHash?: string;
  userAgent?: string;
}

export interface IConsentLogRepository {
  create(input: CreateConsentLogInput): Promise<{ id: string; consentedAt: Date }>;
}
