import crypto from "node:crypto";
import type {
  CreateGatewayPaymentInput,
  GatewayPaymentCreationResult,
  GatewayPaymentDetails,
  IPaymentGateway,
  PaymentStatusValue,
} from "@core/application/ports/checkout.ports";
import { DomainError } from "@core/domain/errors/domain-error";

interface MercadoPagoPaymentResponse {
  id: number | string;
  status: string;
  external_reference?: string | null;
  transaction_amount: number;
  point_of_interaction?: {
    transaction_data?: {
      qr_code?: string;
      qr_code_base64?: string;
      ticket_url?: string;
    };
  };
  transaction_details?: {
    external_resource_url?: string;
  };
  barcode?: {
    content?: string;
  };
}

type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Pick<Response, "ok" | "json">>;

export function mapMercadoPagoStatus(mpStatus: string): PaymentStatusValue {
  switch (mpStatus.toLowerCase()) {
    case "approved":
      return "APPROVED";
    case "rejected":
      return "REJECTED";
    case "cancelled":
      return "CANCELLED";
    case "refunded":
      return "REFUNDED";
    case "charged_back":
      return "CHARGEBACK";
    default:
      return "PENDING";
  }
}

/**
 * Gateway de Pagamentos integrado ao Mercado Pago (Pix, Cartão de Crédito e Boleto).
 * Implementa Double-Check server-to-server para validação de Webhooks.
 * Desenvolvedor: Luis "BG"
 */
export class MercadoPagoPaymentGateway implements IPaymentGateway {
  public readonly providerName = "MERCADO_PAGO";
  private readonly accessToken: string;
  private readonly allowLocalSandboxMock: boolean;
  private readonly fetchImpl: FetchLike;

  constructor(options: {
    accessToken?: string;
    allowLocalSandboxMock?: boolean;
    fetchImpl?: FetchLike;
  }) {
    this.accessToken = options.accessToken?.trim() ?? "";
    this.allowLocalSandboxMock = options.allowLocalSandboxMock ?? false;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  public async createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<GatewayPaymentCreationResult> {
    if (!this.accessToken) {
      if (this.allowLocalSandboxMock) {
        const mockId = `mp-dev-${crypto.randomBytes(6).toString("hex")}`;
        return {
          externalPaymentId: mockId,
          provider: this.providerName,
          status: "PENDING",
          ...(input.paymentMethod === "PIX"
            ? {
                pixQrCode: `00020126580014BR.GOV.BCB.PIX0136chatubastore-dev-${mockId}5204000053039865802BR5913CHATUBA STORE6009SAO PAULO62070503***6304ABCD`,
              }
            : {}),
          ...(input.paymentMethod === "BOLETO"
            ? {
                boletoUrl: `https://sandbox.mercadopago.com.br/boleto/${mockId}`,
                boletoBarcode: "23793381286008301352856000063307789840000019990",
              }
            : {}),
        };
      }

      throw new DomainError(
        "Gateway de pagamentos não configurado no servidor.",
        "PAYMENT_GATEWAY_NOT_CONFIGURED",
        503,
      );
    }

    const paymentMethodId =
      input.paymentMethod === "PIX"
        ? "pix"
        : input.paymentMethod === "BOLETO"
          ? "bolbradesco"
          : undefined;

    const payload: Record<string, unknown> = {
      transaction_amount: Number((input.amountCents / 100).toFixed(2)),
      description: `Pedido ${input.orderNumber} — Chatuba Store`,
      external_reference: input.orderId,
      date_of_expiration: input.expiresAt.toISOString(),
      payer: {
        email: input.payerEmail,
        first_name: input.payerName.split(" ")[0] ?? input.payerName,
      },
      ...(paymentMethodId ? { payment_method_id: paymentMethodId } : {}),
      ...(input.paymentMethod === "CREDIT_CARD"
        ? {
            token: input.cardToken,
            installments: input.installments ?? 1,
          }
        : {}),
    };

    const response = await this.fetchImpl("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": input.idempotencyKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new DomainError(
        "Não foi possível iniciar o pagamento junto ao Mercado Pago.",
        "PAYMENT_CREATION_FAILED",
        502,
      );
    }

    const data = (await response.json()) as MercadoPagoPaymentResponse;

    return {
      externalPaymentId: String(data.id),
      provider: this.providerName,
      status: mapMercadoPagoStatus(data.status),
      pixQrCode: data.point_of_interaction?.transaction_data?.qr_code,
      pixQrCodeBase64: data.point_of_interaction?.transaction_data?.qr_code_base64,
      boletoUrl:
        data.transaction_details?.external_resource_url ??
        data.point_of_interaction?.transaction_data?.ticket_url,
      boletoBarcode: data.barcode?.content,
    };
  }

  public async fetchPaymentDetails(externalPaymentId: string): Promise<GatewayPaymentDetails> {
    if (!this.accessToken) {
      throw new DomainError(
        "MERCADOPAGO_ACCESS_TOKEN obrigatório para validação de webhook.",
        "PAYMENT_GATEWAY_NOT_CONFIGURED",
        503,
      );
    }

    const response = await this.fetchImpl(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(externalPaymentId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(8000),
      },
    );

    if (!response.ok) {
      throw new DomainError(
        "Falha ao consultar pagamento oficial no Mercado Pago.",
        "PAYMENT_FETCH_FAILED",
        502,
      );
    }

    const data = (await response.json()) as MercadoPagoPaymentResponse;

    return {
      externalPaymentId: String(data.id),
      externalReference: data.external_reference ?? null,
      status: mapMercadoPagoStatus(data.status),
      amountCents: Math.round(Number(data.transaction_amount) * 100),
    };
  }
}
