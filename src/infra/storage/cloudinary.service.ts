import crypto from "node:crypto";
import { DomainError } from "@core/domain/errors/domain-error";

export const ALLOWED_UPLOAD_FOLDERS = [
  "chatuba/products",
  "chatuba/banners",
  "chatuba/collections",
] as const;

export type AllowedUploadFolder = (typeof ALLOWED_UPLOAD_FOLDERS)[number];

export interface CloudinarySignUploadInput {
  folder: AllowedUploadFolder;
  timestamp: number;
  publicId?: string;
}

export interface CloudinarySignedUploadParams {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: AllowedUploadFolder;
  signature: string;
  uploadUrl: string;
  allowedFormats: string;
  maxFileSizeBytes: number;
}

export interface CloudinaryImageTransformOptions {
  width?: number;
  height?: number;
  padToStandardRatio?: boolean;
  quality?: "auto" | "auto:best" | "auto:good";
}

/**
 * Serviço Cloudinary para otimização de imagens streetwear em alta definição (AVIF/WebP)
 * e geração de assinaturas criptográficas para Signed Uploads no Painel Admin.
 * Desenvolvedor: Luis "BG"
 */
export class CloudinaryService {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  constructor(config: { cloudName: string; apiKey: string; apiSecret: string }) {
    this.cloudName = config.cloudName.trim();
    this.apiKey = config.apiKey.trim();
    this.apiSecret = config.apiSecret.trim();
  }

  public signUpload(input: CloudinarySignUploadInput): CloudinarySignedUploadParams {
    if (!this.cloudName || !this.apiKey || !this.apiSecret) {
      throw new DomainError(
        "Credenciais do Cloudinary não configuradas no servidor.",
        "STORAGE_NOT_CONFIGURED",
        503,
      );
    }

    if (!ALLOWED_UPLOAD_FOLDERS.includes(input.folder)) {
      throw new DomainError("Pasta de upload não autorizada.", "INVALID_UPLOAD_FOLDER", 400);
    }

    const allowedFormats = "jpg,jpeg,png,webp,avif";
    const paramsToSign: Record<string, string | number> = {
      allowed_formats: allowedFormats,
      folder: input.folder,
      timestamp: input.timestamp,
    };

    if (input.publicId) {
      const sanitizedPublicId = input.publicId.replace(/[^a-zA-Z0-9_-]/g, "");
      if (!sanitizedPublicId) {
        throw new DomainError("Identificador de imagem inválido.", "INVALID_PUBLIC_ID", 400);
      }
      paramsToSign.public_id = sanitizedPublicId;
    }

    const serialized = Object.keys(paramsToSign)
      .sort()
      .map((key) => `${key}=${paramsToSign[key]}`)
      .join("&");

    const signature = crypto
      .createHash("sha1")
      .update(`${serialized}${this.apiSecret}`)
      .digest("hex");

    return {
      cloudName: this.cloudName,
      apiKey: this.apiKey,
      timestamp: input.timestamp,
      folder: input.folder,
      signature,
      uploadUrl: `https://api.cloudinary.com/v1_1/${this.cloudName}/image/upload`,
      allowedFormats,
      maxFileSizeBytes: 8 * 1024 * 1024, // 8 MB para artes em alta resolução
    };
  }
}

/**
 * Injeta transformações f_auto,q_auto em URLs do Cloudinary para entrega ultrarrápida
 * sem sacrificar a nitidez das estampas de anime/fotorrealismo.
 */
export function buildOptimizedCloudinaryUrl(
  rawUrl: string,
  options: CloudinaryImageTransformOptions = {},
): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== "res.cloudinary.com") {
      return rawUrl;
    }

    const uploadMarker = "/image/upload/";
    const markerIndex = parsed.pathname.indexOf(uploadMarker);
    if (markerIndex === -1) {
      return rawUrl;
    }

    const transforms = options.padToStandardRatio
      ? [
          "f_auto",
          `q_${options.quality ?? "auto:best"}`,
          `w_${options.width ?? 1200}`,
          `h_${options.height ?? 1500}`,
          "c_pad",
          "b_rgb:09090b",
        ].join(",")
      : [
          "f_auto",
          `q_${options.quality ?? "auto:best"}`,
          ...(options.width ? [`w_${options.width}`, "c_limit"] : []),
        ].join(",");

    const prefix = parsed.pathname.slice(0, markerIndex + uploadMarker.length);
    const suffix = parsed.pathname.slice(markerIndex + uploadMarker.length);

    if (suffix.startsWith("f_auto,")) {
      return rawUrl;
    }

    parsed.pathname = `${prefix}${transforms}/${suffix}`;
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}
