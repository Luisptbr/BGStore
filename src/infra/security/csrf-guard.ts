import { ForbiddenError } from "@core/domain/errors/auth-errors";

const SAFE_HTTP_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Defesa CSRF em profundidade complementar a SameSite=Lax/Strict:
 * exige que requisições de mutação venham estritamente da mesma origem configurada em APP_URL.
 * Desenvolvedor: Luis "BG"
 */
export function assertSameOriginCsrf(request: Request, allowedAppUrl: string): void {
  if (SAFE_HTTP_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const expectedOrigin = new URL(allowedAppUrl).origin;
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");

  if (originHeader) {
    if (originHeader !== expectedOrigin) {
      throw new ForbiddenError("Origem da requisição não autorizada (proteção CSRF).");
    }
    return;
  }

  if (refererHeader) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      if (refererOrigin === expectedOrigin) {
        return;
      }
    } catch {
      throw new ForbiddenError("Cabeçalho Referer inválido (proteção CSRF).");
    }
  }

  throw new ForbiddenError("Cabeçalho de origem ausente ou inválido (proteção CSRF).");
}
