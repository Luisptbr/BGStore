import { describe, expect, it } from "vitest";
import { CryptoTokenService, timingSafeEqualHex } from "@infra/security/token-service";

const TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OTHER_SECRET = "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";

describe("CryptoTokenService", () => {
  const tokenService = new CryptoTokenService(TEST_SECRET);

  it("deve gerar token opaco de 32 bytes com hash SHA-256 consistente e único", () => {
    const first = tokenService.generateOpaqueToken();
    const second = tokenService.generateOpaqueToken();

    expect(first.rawToken).not.toBe(second.rawToken);
    expect(first.tokenHash).toHaveLength(64);
    expect(tokenService.hashOpaqueToken(first.rawToken)).toBe(first.tokenHash);
  });

  it("deve assinar e validar JWT de Access Token com claims íntegras", async () => {
    const jwt = await tokenService.signAccessToken({
      sub: "user-uuid-123",
      role: "ADMIN",
      emailVerified: true,
      sid: "session-uuid-999",
    });

    const verified = await tokenService.verifyAccessToken(jwt);

    expect(verified).toEqual({
      sub: "user-uuid-123",
      role: "ADMIN",
      emailVerified: true,
      sid: "session-uuid-999",
    });
  });

  it("deve rejeitar JWT assinado com segredo diferente ou adulterado", async () => {
    const otherService = new CryptoTokenService(OTHER_SECRET);
    const foreignJwt = await otherService.signAccessToken({
      sub: "user-1",
      role: "CUSTOMER",
      emailVerified: true,
      sid: "sid-1",
    });

    expect(await tokenService.verifyAccessToken(foreignJwt)).toBeNull();
    expect(await tokenService.verifyAccessToken(`${foreignJwt}tamper`)).toBeNull();
  });

  it("deve rejeitar JWT expirado", async () => {
    const expiredJwt = await tokenService.signAccessToken(
      {
        sub: "user-1",
        role: "CUSTOMER",
        emailVerified: true,
        sid: "sid-1",
      },
      -5,
    );

    expect(await tokenService.verifyAccessToken(expiredJwt)).toBeNull();
  });

  it("deve comparar hashes hexadecimais em tempo constante", () => {
    const hash = tokenService.hashOpaqueToken("chatuba-token");

    expect(timingSafeEqualHex(hash, hash)).toBe(true);
    expect(timingSafeEqualHex(hash, "0".repeat(64))).toBe(false);
    expect(timingSafeEqualHex(hash, "curto")).toBe(false);
  });
});
