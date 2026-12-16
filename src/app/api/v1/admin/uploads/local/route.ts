import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { DomainError } from "@core/domain/errors/domain-error";
import { createAdminServices } from "@infra/factories/admin.factory";
import { requireAuth } from "@infra/security/auth-guard";
import { assertSameOriginCsrf } from "@infra/security/csrf-guard";
import { handleApiError } from "@infra/security/request-meta";
import {
  detectSafeImageFormat,
  MAX_IMAGE_UPLOAD_BYTES,
} from "@infra/storage/image-magic-bytes";

const UPLOAD_ROOT_DIR = path.join(process.cwd(), "public", "uploads", "products");
const MAX_FILES_PER_REQUEST = 10;

export interface UploadedImageItem {
  publicId: string;
  url: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

/**
 * Upload múltiplo de imagens para ambiente local/Docker (fallback quando Cloudinary não configurado).
 * Segurança:
 *  - Exige ADMIN + emailVerified no banco + CSRF Same-Origin
 *  - Valida Magic Bytes reais (aceita apenas JPG, PNG, WebP e AVIF; bloqueia SVG/scripts)
 *  - Limita tamanho (8 MB/arquivo) e gera nomes UUID seguros (anti path-traversal)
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

    const formData = await request.formData();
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

    await fs.mkdir(UPLOAD_ROOT_DIR, { recursive: true });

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
      const buffer = Buffer.from(arrayBuffer);
      const detected = detectSafeImageFormat(buffer);

      if (!detected) {
        throw new DomainError(
          `Arquivo "${file.name}" não é uma imagem válida (aceito: JPG, PNG, WebP ou AVIF).`,
          "INVALID_IMAGE_FORMAT",
          400,
        );
      }

      const fileId = crypto.randomUUID();
      const safeFileName = `${fileId}.${detected.extension}`;
      const destinationPath = path.join(UPLOAD_ROOT_DIR, safeFileName);

      await fs.writeFile(destinationPath, buffer);

      uploaded.push({
        publicId: `local/products/${safeFileName}`,
        url: `/api/v1/uploads/products/${safeFileName}`,
        originalName: file.name,
        mimeType: detected.mimeType,
        sizeBytes: buffer.length,
      });
    }

    return NextResponse.json({ images: uploaded }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
