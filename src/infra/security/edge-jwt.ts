import { jwtVerify } from "jose/jwt/verify";
import type { AccessTokenPayload, AuthRole } from "@core/application/ports/security.ports";

const JWT_ISSUER = "chatuba-store";
const JWT_AUDIENCE = "chatuba-store-web";

/**
 * Verificador de JWT 100% compatível com Edge Runtime (Next.js Middleware).
 * Não importa módulos exclusivos de Node.js.
 * Desenvolvedor: Luis "BG"
 */
export async function verifyAccessTokenEdge(
  token: string,
  secret: string,
): Promise<AccessTokenPayload | null> {
  if (!token || secret.length < 32) {
    return null;
  }

  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ["HS256"],
    });

    const sub = typeof payload.sub === "string" ? payload.sub : null;
    const role = payload.role;
    const emailVerified = payload.emailVerified;
    const sid = typeof payload.sid === "string" ? payload.sid : null;

    if (
      !sub ||
      !sid ||
      emailVerified !== true ||
      (role !== "CUSTOMER" && role !== "ADMIN")
    ) {
      return null;
    }

    return {
      sub,
      role: role as AuthRole,
      emailVerified: true,
      sid,
    };
  } catch {
    return null;
  }
}
