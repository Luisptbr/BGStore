/**
 * Sanitiza parâmetro de redirecionamento pós-login para prevenir Open Redirect.
 * Aceita apenas caminhos internos começando com "/" e bloqueia "//", protocolos e contrabarras.
 * Desenvolvedor: Luis "BG"
 */
export function sanitizeRedirectPath(rawPath: string | null | undefined, fallback = "/"): string {
  if (!rawPath) {
    return fallback;
  }

  const trimmed = rawPath.trim();

  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("://")
  ) {
    return fallback;
  }

  return trimmed;
}
