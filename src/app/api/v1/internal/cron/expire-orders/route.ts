import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createCheckoutServices } from "@infra/factories/checkout.factory";
import { handleApiError } from "@infra/security/request-meta";
import { timingSafeEqualHex } from "@infra/security/token-service";

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Endpoint interno para cron/worker liberar reservas de estoque de pedidos Pix/Boleto expirados.
 * Autenticado por INTERNAL_CRON_SECRET com comparação em tempo constante.
 * Desenvolvedor: Luis "BG"
 */
export async function POST(request: Request) {
  try {
    const services = createCheckoutServices();
    const authHeader = request.headers.get("authorization") ?? "";
    const providedToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    const expectedHash = sha256Hex(services.env.INTERNAL_CRON_SECRET);
    const providedHash = sha256Hex(providedToken);

    if (!providedToken || !timingSafeEqualHex(providedHash, expectedHash)) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Credencial de cron inválida." } },
        { status: 401 },
      );
    }

    const result = await services.expirePendingOrders.execute(50);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
