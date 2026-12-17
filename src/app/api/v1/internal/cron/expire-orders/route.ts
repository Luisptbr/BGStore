import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createCheckoutServices } from "@infra/factories/checkout.factory";
import { handleApiError } from "@infra/security/request-meta";
import { timingSafeEqualHex } from "@infra/security/token-service";

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function isAuthorizedCronToken(providedToken: string, allowedSecrets: string[]): boolean {
  if (!providedToken) {
    return false;
  }

  const providedHash = sha256Hex(providedToken);
  return allowedSecrets
    .filter((secret) => secret.trim().length > 0)
    .some((secret) => timingSafeEqualHex(providedHash, sha256Hex(secret.trim())));
}

/**
 * Endpoint interno para cron/worker liberar reservas de estoque de pedidos Pix/Boleto expirados.
 * Aceita GET (Vercel Cron) e POST (chamadas manuais ou cron externo como cron-job.org).
 * Autenticado por INTERNAL_CRON_SECRET ou CRON_SECRET com comparação em tempo constante.
 * Desenvolvedor: Luis "BG"
 */
async function handleExpireOrders(request: Request) {
  try {
    const services = createCheckoutServices();
    const authHeader = request.headers.get("authorization") ?? "";
    const providedToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    const authorized = isAuthorizedCronToken(providedToken, [
      services.env.INTERNAL_CRON_SECRET,
      services.env.CRON_SECRET,
    ]);

    if (!authorized) {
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

export async function GET(request: Request) {
  return handleExpireOrders(request);
}

export async function POST(request: Request) {
  return handleExpireOrders(request);
}
