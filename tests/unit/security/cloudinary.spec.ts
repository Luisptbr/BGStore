import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { DomainError } from "@core/domain/errors/domain-error";
import {
  buildOptimizedCloudinaryUrl,
  CloudinaryService,
  type AllowedUploadFolder,
} from "@infra/storage/cloudinary.service";

describe("CloudinaryService", () => {
  const service = new CloudinaryService({
    cloudName: "chatuba-cloud",
    apiKey: "1234567890",
    apiSecret: "super-secret-cloudinary",
  });

  it("deve gerar assinatura SHA-1 oficial do Cloudinary para Signed Upload", () => {
    const timestamp = 1750000000;
    const signed = service.signUpload({
      folder: "chatuba/products",
      timestamp,
    });

    const expectedString =
      "allowed_formats=jpg,jpeg,png,webp,avif&folder=chatuba/products&timestamp=1750000000super-secret-cloudinary";
    const expectedSig = crypto.createHash("sha1").update(expectedString).digest("hex");

    expect(signed.signature).toBe(expectedSig);
    expect(signed.uploadUrl).toBe("https://api.cloudinary.com/v1_1/chatuba-cloud/image/upload");
  });

  it("deve bloquear pastas de upload não autorizadas", () => {
    expect(() =>
      service.signUpload({
        folder: "../etc/passwd" as AllowedUploadFolder,
        timestamp: 1750000000,
      }),
    ).toThrow(DomainError);
  });

  it("deve injetar f_auto,q_auto em URLs Cloudinary sem quebrar URLs externas", () => {
    const optimized = buildOptimizedCloudinaryUrl(
      "https://res.cloudinary.com/chatuba/image/upload/v12345/drop01.png",
      { width: 1200, quality: "auto:best" },
    );
    expect(optimized).toBe(
      "https://res.cloudinary.com/chatuba/image/upload/f_auto,q_auto:best,w_1200,c_limit/v12345/drop01.png",
    );

    // Idempotente se já estiver otimizada
    expect(buildOptimizedCloudinaryUrl(optimized, { width: 1200 })).toBe(optimized);

    // Não altera URLs de outros hosts
    expect(buildOptimizedCloudinaryUrl("https://example.com/foto.png")).toBe(
      "https://example.com/foto.png",
    );
  });
});
