import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { DomainError } from "@core/domain/errors/domain-error";
import { createAdminServices } from "@infra/factories/admin.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { handleApiError } from "@infra/security/request-meta";
import { MAX_IMAGE_UPLOAD_BYTES } from "@infra/storage/image-magic-bytes";
import {
  normalizeBannerImage,
  normalizeProductImage,
} from "@infra/storage/image-normalizer.service";

const UPLOAD_BASE_DIR = path.join(process.cwd(), "public", "uploads");
const MAX_FILES_PER_REQUEST = 5;

export interface UploadedImageItem {
  publicId: string;
  url: string;
  originalName: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Upload múltiplo de imagens para ambiente local/Docker com padronização automática WebP HD:
 *  - target="products" (padrão): 1200x1500px (4:5)
 *  - target="banners": 1920x900px (widescreen)
 *
 * Segurança:
 *  - Exige ADMIN + emailVerified no banco + CSRF Same-Origin
 *  - Valida Magic Bytes reais + limite de pixels anti-decompression-bomb
 *  - Remove metadados EXIF/GPS
 * Desenvolvedor: Luis "BG"
 */
export async function POST(request: NextRequest) {
  try {
    const services = createAdminServices();
    assertSameOriginCsrf(request, services.env.APP_URL);

    await requireAuth(request, {
      requiredRole: "ADMIN",
      checkDatabase: true,
    });

    if (process.env.VERCEL === "1") {
      throw new DomainError(
        "Em produção na Vercel o disco é efêmero. Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY e CLOUDINARY_API_SECRET nas variáveis de ambiente para enviar imagens.",
        "STORAGE_NOT_CONFIGURED",
        503,
      );
    }

    const formData = await request.formData();
    const target = formData.get("target") === "banners" ? "banners" : "products";
    const rawFiles = formData.getAll("files");
    const files = rawFiles.filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      throw new DomainError("Selecione ao menos uma imagem para enviar.", "NO_FILES_PROVIDED", 400);
    }

    if (files.length > MAX_FILES_PER_REQUEST) {
      throw new DomainError(
        `Envie no máximo ${MAX_FILES_PER_REQUEST} imagens por vez.`,
        "TOO_MANY_FILES",
        400,
      );
    }

    const destinationDir = path.join(UPLOAD_BASE_DIR, target);
    await fs.mkdir(destinationDir, { recursive: true });

    const uploaded: UploadedImageItem[] = [];

    for (const file of files) {
      if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
        throw new DomainError(
          `Arquivo "${file.name}" excede o limite de 8 MB ou está vazio.`,
          "INVALID_FILE_SIZE",
          400,
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const rawBuffer = Buffer.from(arrayBuffer);
      const normalized =
        target === "banners"
          ? await normalizeBannerImage(rawBuffer)
          : await normalizeProductImage(rawBuffer);

      const fileId = crypto.randomUUID();
      const safeFileName = `${fileId}.${normalized.extension}`;
      const destinationPath = path.join(destinationDir, safeFileName);

      await fs.writeFile(destinationPath, normalized.buffer);

      uploaded.push({
        publicId: `local/${target}/${safeFileName}`,
        url: `/api/v1/uploads/${target}/${safeFileName}`,
        originalName: file.name,
        mimeType: normalized.mimeType,
        width: normalized.width,
        height: normalized.height,
        sizeBytes: normalized.buffer.length,
      });
    }

    return NextResponse.json({ images: uploaded }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
