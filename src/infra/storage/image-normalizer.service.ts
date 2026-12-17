import sharp from "sharp";
import { DomainError } from "@core/domain/errors/domain-error";
import { detectSafeImageFormat } from "@infra/storage/image-magic-bytes";

/**
 * Padrões editoriais oficiais da loja:
 * - Produtos: 1200x1500px (proporção 4:5 HD)
 * - Banners de Vitrine: 1920x900px (widescreen HD)
 * Desenvolvedor: Luis "BG"
 */
export const STANDARD_PRODUCT_IMAGE_WIDTH = 1200;
export const STANDARD_PRODUCT_IMAGE_HEIGHT = 1500;
export const STANDARD_BANNER_IMAGE_WIDTH = 1920;
export const STANDARD_BANNER_IMAGE_HEIGHT = 900;
export const STANDARD_IMAGE_QUALITY = 88;
const MAX_INPUT_PIXELS = 50_000_000; // Proteção anti-DoS contra Decompression Bombs

const STORE_OBSIDIAN_BACKGROUND = {
  r: 9,
  g: 9,
  b: 11,
  alpha: 1,
} as const;

export interface NormalizedImageResult {
  buffer: Buffer;
  width: number;
  height: number;
  extension: "webp";
  mimeType: "image/webp";
}

async function normalizeToStandardCanvas(
  inputBuffer: Buffer,
  targetWidth: number,
  targetHeight: number,
): Promise<NormalizedImageResult> {
  const detected = detectSafeImageFormat(inputBuffer);
  if (!detected) {
    throw new DomainError(
      "Arquivo enviado não é uma imagem válida (formatos aceitos: JPG, PNG, WebP ou AVIF).",
      "INVALID_IMAGE_FORMAT",
      400,
    );
  }

  try {
    const normalizedBuffer = await sharp(inputBuffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: "truncated",
    })
      .rotate()
      .resize(targetWidth, targetHeight, {
        fit: "contain",
        position: "centre",
        background: STORE_OBSIDIAN_BACKGROUND,
        withoutEnlargement: false,
      })
      .webp({ quality: STANDARD_IMAGE_QUALITY })
      .toBuffer();

    return {
      buffer: normalizedBuffer,
      width: targetWidth,
      height: targetHeight,
      extension: "webp",
      mimeType: "image/webp",
    };
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }

    throw new DomainError(
      "Não foi possível processar e padronizar a imagem enviada.",
      "IMAGE_PROCESSING_FAILED",
      400,
    );
  }
}

/**
 * Padroniza fotos de produto para exatamente 1200x1500px (4:5) WebP HD sem cortar a estampa.
 */
export async function normalizeProductImage(inputBuffer: Buffer): Promise<NormalizedImageResult> {
  return normalizeToStandardCanvas(
    inputBuffer,
    STANDARD_PRODUCT_IMAGE_WIDTH,
    STANDARD_PRODUCT_IMAGE_HEIGHT,
  );
}

/**
 * Padroniza banners da vitrine para exatamente 1920x900px widescreen WebP HD sem cortar a arte.
 */
export async function normalizeBannerImage(inputBuffer: Buffer): Promise<NormalizedImageResult> {
  return normalizeToStandardCanvas(
    inputBuffer,
    STANDARD_BANNER_IMAGE_WIDTH,
    STANDARD_BANNER_IMAGE_HEIGHT,
  );
}
