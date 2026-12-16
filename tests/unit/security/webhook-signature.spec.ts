import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyMercadoPagoWebhookSignature } from "@infra/security/webhook-signature";

describe("verifyMercadoPagoWebhookSignature (HMAC-SHA256 + Anti-Replay)", () => {
  const secret = "mp-webhook-secret-chatuba-2026";
  const nowSec = 1_750_000_000;

  function sign(dataId: string, requestId: string, ts: number, signingSecret = secret): string {
    const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
    const v1 = crypto.createHmac("sha256", signingSecret).update(manifest).digest("hex");
    return `ts=${ts},v1=${v1}`;
  }

  it("deve aprovar assinatura HMAC-SHA256 legítima dentro da janela de 5 minutos", () => {
    const header = sign("987654321", "req-uuid-1", nowSec - 60);

    const result = verifyMercadoPagoWebhookSignature({
      xSignatureHeader: header,
      xRequestIdHeader: "req-uuid-1",
      dataId: "987654321",
      webhookSecret: secret,
      nowSeconds: nowSec,
    });

    expect(result).toEqual({ valid: true });
  });

  it("deve rejeitar replay attack com timestamp fora da janela de 5 minutos", () => {
    const oldHeader = sign("987654321", "req-uuid-1", nowSec - 301);

    const result = verifyMercadoPagoWebhookSignature({
      xSignatureHeader: oldHeader,
      xRequestIdHeader: "req-uuid-1",
      dataId: "987654321",
      webhookSecret: secret,
      nowSeconds: nowSec,
    });

    expect(result).toEqual({ valid: false, reason: "SIGNATURE_TIMESTAMP_OUT_OF_WINDOW" });
  });

  it("deve rejeitar assinatura forjada ou dataId adulterado", () => {
    const header = sign("987654321", "req-uuid-1", nowSec, "segredo-errado");

    expect(
      verifyMercadoPagoWebhookSignature({
        xSignatureHeader: header,
        xRequestIdHeader: "req-uuid-1",
        dataId: "987654321",
        webhookSecret: secret,
        nowSeconds: nowSec,
      }),
    ).toEqual({ valid: false, reason: "SIGNATURE_MISMATCH" });

    const validForAnotherId = sign("111", "req-uuid-1", nowSec);
    expect(
      verifyMercadoPagoWebhookSignature({
        xSignatureHeader: validForAnotherId,
        xRequestIdHeader: "req-uuid-1",
        dataId: "222",
        webhookSecret: secret,
        nowSeconds: nowSec,
      }),
    ).toEqual({ valid: false, reason: "SIGNATURE_MISMATCH" });
  });
});
