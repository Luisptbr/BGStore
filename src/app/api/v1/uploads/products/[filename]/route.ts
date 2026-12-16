import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

const UPLOAD_ROOT_DIR = path.join(process.cwd(), "public", "uploads", "products");
const SAFE_FILENAME_REGEX = /^[a-f0-9-]{36}\.(jpg|png|webp|avif)$/i;

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

interface RouteContext {
  params: Promise<{ filename: string }>;
}

/**
 * Serve imagens enviadas localmente em runtime no Docker sem depender de rebuild do Next.js.
 * Protegido contra path traversal via regex estrita de UUID + extensão permitida.
 * Desenvolvedor: Luis "BG"
 */
export async function GET(_request: Request, context: RouteContext) {
  const { filename } = await context.params;

  if (!SAFE_FILENAME_REGEX.test(filename)) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Arquivo inválido." } },
      { status: 404 },
    );
  }

  const ext = filename.split(".").pop()?.toLowerCase() ?? "jpg";
  const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";
  const fullPath = path.join(UPLOAD_ROOT_DIR, filename);

  try {
    const fileBuffer = await fs.readFile(fullPath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Imagem não encontrada." } },
      { status: 404 },
    );
  }
}
