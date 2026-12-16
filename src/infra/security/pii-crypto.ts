import crypto from "node:crypto";
import type { IPiiCryptoService } from "@core/application/ports/security.ports";

const AES_ALGORITHM = "aes-256-gcm";
const IV_BYTE_LENGTH = 12;

/**
 * Criptografia autenticada (AES-256-GCM) e HMAC com pepper para dados sensíveis (LGPD, ex: CPF).
 * Desenvolvedor: Luis "BG"
 */
export class AesGcmPiiCryptoService implements IPiiCryptoService {
  private readonly encryptionKey: Buffer;
  private readonly pepper: string;

  constructor(encryptionKeyHex: string, pepper: string) {
    if (!/^[0-9a-fA-F]{64}$/.test(encryptionKeyHex)) {
      throw new Error("PII_ENCRYPTION_KEY deve ser uma string hexadecimal de 64 caracteres (32 bytes).");
    }

    if (pepper.length < 16) {
      throw new Error("CPF_HASH_PEPPER deve conter no mínimo 16 caracteres.");
    }

    this.encryptionKey = Buffer.from(encryptionKeyHex, "hex");
    this.pepper = pepper;
  }

  public hashWithPepper(value: string): string {
    return crypto.createHmac("sha256", this.pepper).update(value).digest("hex");
  }

  public encrypt(plaintext: string): string {
    const iv = crypto.randomBytes(IV_BYTE_LENGTH);
    const cipher = crypto.createCipheriv(AES_ALGORITHM, this.encryptionKey, iv);

    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return [
      iv.toString("base64url"),
      authTag.toString("base64url"),
      encrypted.toString("base64url"),
    ].join(".");
  }

  public decrypt(ciphertext: string): string {
    const parts = ciphertext.split(".");

    if (parts.length !== 3) {
      throw new Error("Formato de dado criptografado inválido.");
    }

    const [ivB64, authTagB64, dataB64] = parts;

    if (!ivB64 || !authTagB64 || !dataB64) {
      throw new Error("Componentes criptográficos ausentes.");
    }

    const iv = Buffer.from(ivB64, "base64url");
    const authTag = Buffer.from(authTagB64, "base64url");
    const encryptedData = Buffer.from(dataB64, "base64url");

    const decipher = crypto.createDecipheriv(AES_ALGORITHM, this.encryptionKey, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);
    return decrypted.toString("utf8");
  }
}
