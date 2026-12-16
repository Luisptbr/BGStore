import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createCheckoutServices } from "@infra/factories/checkout.factory";
import { handleApiError } from "@infra/security/request-meta";
import { verifyMercadoPagoWebhookSignature } from "@infra/security/webhook-signature";

interface MercadoPagoWebhookBody {
  id?: string | number;
  type?: string;
  action?: string;
  data?: {
    id?: string | number;
  };
}

/**
 * Endpoint oficial de Webhook do Mercado Pago.
 * 1. Lê rawBody sem pré-alteração
 * 2. Valida HMAC-SHA256 + janela anti-replay de 5 minutos (timingSafeEqual)
 * 3. Garante idempotência em WebhookEvent + Double-Check server-to-server na API oficial
 * Desenvolvedor: Luis "BG"
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const webhookSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET ?? "";

    let parsed: MercadoPagoWebhookBody;
    try {
      parsed = JSON.parse(rawBody) as MercadoPagoWebhookBody;
    } catch {
      return NextResponse.json(
        { error: { code: "INVALID_PAYLOAD", message: "JSON inválido." } },
        { status: 400 },
      );
    }

    const dataId =
      request.nextUrl.searchParams.get("data.id") ??
      (parsed.data?.id !== undefined ? String(parsed.data.id) : "");

    const signatureCheck = verifyMercadoPagoWebhookSignature({
      xSignatureHeader: request.headers.get("x-signature"),
      xRequestIdHeader: request.headers.get("x-request-id"),
      dataId,
      webhookSecret,
    });

    if (!signatureCheck.valid) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_WEBHOOK_SIGNATURE",
            message: "Assinatura criptográfica do webhook inválida.",
          },
        },
        { status: 401 },
      );
    }

    const eventType = parsed.type ?? parsed.action ?? "payment";
    if (!eventType.startsWith("payment") || !dataId) {
      return NextResponse.json({ received: true, ignored: true }, { status: 200 });
    }

    const externalEventId = `mp:${parsed.id ?? request.headers.get("x-request-id")}:${dataId}:${parsed.action ?? eventType}`;
    const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex");

    const services = createCheckoutServices();
    const result = await services.processPaymentWebhook.execute({
      provider: "MERCADO_PAGO",
      externalEventId,
      eventType,
      externalPaymentId: dataId,
      payloadHash,
    });

    return NextResponse.json({ received: true, ...result }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
