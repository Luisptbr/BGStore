import crypto from "node:crypto";
import { timingSafeEqualHex } from "@infra/security/token-service";

const DEFAULT_MAX_REPLAY_AGE_SECONDS = 300; // 5 minutos

export interface MercadoPagoSignatureInput {
  xSignatureHeader: string | null;
  xRequestIdHeader: string | null;
  dataId: string;
  webhookSecret: string;
  nowSeconds?: number;
  maxReplayAgeSeconds?: number;
}

export interface SignatureVerificationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validação criptográfica oficial dos Webhooks do Mercado Pago:
 * - Parse seguro de x-signature (ts e v1)
 * - Proteção anti-replay com janela máxima de 5 minutos
 * - Manifesto oficial "id:{dataId};request-id:{requestId};ts:{ts};" com HMAC-SHA256
 * - Comparação em tempo constante (crypto.timingSafeEqual)
 * Desenvolvedor: Luis "BG"
 */
export function verifyMercadoPagoWebhookSignature(
  input: MercadoPagoSignatureInput,
): SignatureVerificationResult {
  if (!input.webhookSecret) {
    return { valid: false, reason: "WEBHOOK_SECRET_MISSING" };
  }

  if (!input.xSignatureHeader || !input.xRequestIdHeader || !input.dataId) {
    return { valid: false, reason: "REQUIRED_HEADERS_MISSING" };
  }

  let ts: string | null = null;
  let v1: string | null = null;

  for (const part of input.xSignatureHeader.split(",")) {
    const [rawKey, rawValue] = part.split("=");
    const key = rawKey?.trim();
    const value = rawValue?.trim();
    if (key === "ts" && value) {
      ts = value;
    } else if (key === "v1" && value) {
      v1 = value.toLowerCase();
    }
  }

  if (!ts || !v1 || !/^\d+$/.test(ts) || !/^[0-9a-f]{64}$/.test(v1)) {
    return { valid: false, reason: "MALFORMED_SIGNATURE_HEADER" };
  }

  const timestampSec = Number.parseInt(ts, 10);
  const nowSec = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAge = input.maxReplayAgeSeconds ?? DEFAULT_MAX_REPLAY_AGE_SECONDS;

  if (Math.abs(nowSec - timestampSec) > maxAge) {
    return { valid: false, reason: "SIGNATURE_TIMESTAMP_OUT_OF_WINDOW" };
  }

  const normalizedDataId = input.dataId.trim().toLowerCase();
  const manifest = `id:${normalizedDataId};request-id:${input.xRequestIdHeader.trim()};ts:${ts};`;

  const computedHmac = crypto
    .createHmac("sha256", input.webhookSecret)
    .update(manifest)
    .digest("hex");

  if (!timingSafeEqualHex(computedHmac, v1)) {
    return { valid: false, reason: "SIGNATURE_MISMATCH" };
  }

  return { valid: true };
}
