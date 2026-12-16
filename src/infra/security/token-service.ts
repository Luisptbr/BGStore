import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type {
  AccessTokenPayload,
  AuthRole,
  GeneratedOpaqueToken,
  ITokenService,
} from "@core/application/ports/security.ports";

const JWT_ISSUER = "chatuba-store";
const JWT_AUDIENCE = "chatuba-store-web";
const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 900; // 15 minutos
const DEFAULT_OPAQUE_TOKEN_BYTES = 32; // 256 bits de entropia

/**
 * Comparação em tempo constante para hashes/assinaturas hexadecimais (anti timing-attack).
 */
export function timingSafeEqualHex(leftHex: string, rightHex: string): boolean {
  if (leftHex.length !== rightHex.length || leftHex.length === 0) {
    return false;
  }

  const leftBuf = Buffer.from(leftHex, "utf8");
  const rightBuf = Buffer.from(rightHex, "utf8");

  if (leftBuf.length !== rightBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuf, rightBuf);
}

/**
 * Serviço criptográfico de tokens opacos (verificação, reset, refresh) e JWT curto via `jose`.
 * Desenvolvedor: Luis "BG"
 */
export class CryptoTokenService implements ITokenService {
  private readonly secretKey: Uint8Array;

  constructor(jwtAccessSecret: string) {
    if (jwtAccessSecret.length < 32) {
      throw new Error("JWT_ACCESS_SECRET deve conter no mínimo 32 caracteres.");
    }

    this.secretKey = new TextEncoder().encode(jwtAccessSecret);
  }

  public generateOpaqueToken(byteLength = DEFAULT_OPAQUE_TOKEN_BYTES): GeneratedOpaqueToken {
    const rawToken = crypto.randomBytes(byteLength).toString("base64url");
    const tokenHash = this.hashOpaqueToken(rawToken);
    return { rawToken, tokenHash };
  }

  public hashOpaqueToken(rawToken: string): string {
    return crypto.createHash("sha256").update(rawToken).digest("hex");
  }

  public async signAccessToken(
    payload: AccessTokenPayload,
    ttlSeconds = DEFAULT_ACCESS_TOKEN_TTL_SECONDS,
  ): Promise<string> {
    return new SignJWT({
      role: payload.role,
      emailVerified: payload.emailVerified,
      sid: payload.sid,
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(payload.sub)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime(`${ttlSeconds}s`)
      .sign(this.secretKey);
  }

  public async verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
    if (!token) {
      return null;
    }

    try {
      const { payload } = await jwtVerify(token, this.secretKey, {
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
}
