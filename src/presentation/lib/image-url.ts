/**
 * Utilitários seguros para renderização de imagens com `next/image`.
 *
 * - Mantém a otimização server-side do Next.js restrita a hosts explicitamente
 *   autorizados em `next.config.ts` (evitando superfície de SSRF via `/_next/image`).
 * - Marca automaticamente uploads locais (`/api/...`) e URLs HTTPS externas
 *   cadastradas pelo admin como `unoptimized`, impedindo erros em tempo de
 *   execução (`Invalid src prop ... is not configured under images`).
 *
 * Desenvolvedor: Luis "BG"
 */

export const NEXT_OPTIMIZED_IMAGE_HOSTS = new Set<string>(["res.cloudinary.com"]);

export function isSafeRenderableImageUrl(src: string | null | undefined): src is string {
  if (!src) {
    return false;
  }

  const trimmed = src.trim();
  if (!trimmed) {
    return false;
  }

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function shouldUnoptimizeImage(src: string): boolean {
  const trimmed = src.trim();

  if (trimmed.startsWith("/api/")) {
    return true;
  }

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return true;
    }
    return !NEXT_OPTIMIZED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return true;
  }
}
