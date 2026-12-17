import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { DomainError } from "@core/domain/errors/domain-error";
import {
  normalizeBannerImage,
  normalizeProductImage,
  STANDARD_BANNER_IMAGE_HEIGHT,
  STANDARD_BANNER_IMAGE_WIDTH,
  STANDARD_PRODUCT_IMAGE_HEIGHT,
  STANDARD_PRODUCT_IMAGE_WIDTH,
} from "@infra/storage/image-normalizer.service";

describe("normalizeProductImage (Redimensionamento Padronizado 1200x1500 WebP)", () => {
  it("deve redimensionar qualquer imagem válida (ex: horizontal 640x360) para exatamente 1200x1500 WebP", async () => {
    const rawLandscapePng = await sharp({
      create: {
        width: 640,
        height: 360,
        channels: 3,
        background: { r: 225, g: 29, b: 72 },
      },
    })
      .png()
      .toBuffer();

    const normalized = await normalizeProductImage(rawLandscapePng);
    const meta = await sharp(normalized.buffer).metadata();

    expect(normalized.width).toBe(STANDARD_PRODUCT_IMAGE_WIDTH);
    expect(normalized.height).toBe(STANDARD_PRODUCT_IMAGE_HEIGHT);
    expect(normalized.extension).toBe("webp");
    expect(normalized.mimeType).toBe("image/webp");
    expect(meta.width).toBe(1200);
    expect(meta.height).toBe(1500);
    expect(meta.format).toBe("webp");
  });

  it("deve redimensionar banner enviado para exatamente 1920x900 WebP HD", async () => {
    const rawSquarePng = await sharp({
      create: {
        width: 800,
        height: 800,
        channels: 3,
        background: { r: 24, g: 24, b: 27 },
      },
    })
      .png()
      .toBuffer();

    const normalized = await normalizeBannerImage(rawSquarePng);
    const meta = await sharp(normalized.buffer).metadata();

    expect(normalized.width).toBe(STANDARD_BANNER_IMAGE_WIDTH);
    expect(normalized.height).toBe(STANDARD_BANNER_IMAGE_HEIGHT);
    expect(meta.width).toBe(1920);
    expect(meta.height).toBe(900);
    expect(meta.format).toBe("webp");
  });

  it("deve rejeitar arquivo não-imagem antes de acionar o sharp", async () => {
    const fakeBuffer = Buffer.from("<html><body>arquivo malicioso</body></html>", "utf8");
    await expect(normalizeProductImage(fakeBuffer)).rejects.toThrow(DomainError);
  });
});
