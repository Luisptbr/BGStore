import { NextResponse, type NextRequest } from "next/server";
import { getCookieNames } from "@infra/security/cookie-manager";
import { verifyAccessTokenEdge } from "@infra/security/edge-jwt";

const CUSTOMER_PROTECTED_PREFIXES = ["/minha-conta", "/checkout"];
const ADMIN_PROTECTED_PREFIXES = ["/admin", "/api/v1/admin"];

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function buildContentSecurityPolicy(nonce: string, isProduction: boolean): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "https://challenges.cloudflare.com",
    "https://sdk.mercadopago.com",
    ...(isProduction ? [] : ["'unsafe-eval'"]),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://res.cloudinary.com",
    "font-src 'self' data:",
    "connect-src 'self' https://challenges.cloudflare.com https://api.mercadopago.com https://api.cloudinary.com",
    "frame-src https://challenges.cloudflare.com https://www.mercadopago.com.br",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Middleware Edge da Chatuba Store:
 * 1. Injeta Content-Security-Policy dinâmica com nonce por requisição.
 * 2. Protege rotas de cliente (/minha-conta, /checkout) e admin (/admin, /api/v1/admin) na borda.
 * Nota: toda rota sensível também executa requireAuth() no backend (Defesa em Profundidade).
 * Desenvolvedor: Luis "BG"
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProduction = process.env.NODE_ENV === "production";
  const nonce = generateNonce();
  const csp = buildContentSecurityPolicy(nonce, isProduction);

  const needsAdmin = matchesPrefix(pathname, ADMIN_PROTECTED_PREFIXES);
  const needsCustomer = matchesPrefix(pathname, CUSTOMER_PROTECTED_PREFIXES);

  if (needsAdmin || needsCustomer) {
    const cookieNames = getCookieNames(isProduction);
    const accessToken = request.cookies.get(cookieNames.accessToken)?.value ?? "";
    const secret = process.env.JWT_ACCESS_SECRET ?? "";
    const session = await verifyAccessTokenEdge(accessToken, secret);

    const isApiRoute = pathname.startsWith("/api/");

    if (!session || session.emailVerified !== true) {
      if (isApiRoute) {
        return NextResponse.json(
          { error: { code: "UNAUTHORIZED", message: "Autenticação necessária." } },
          { status: 401, headers: { "Content-Security-Policy": csp } },
        );
      }

      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.headers.set("Content-Security-Policy", csp);
      return redirectResponse;
    }

    if (needsAdmin && session.role !== "ADMIN") {
      if (isApiRoute) {
        return NextResponse.json(
          { error: { code: "FORBIDDEN", message: "Acesso restrito a administradores." } },
          { status: 403, headers: { "Content-Security-Policy": csp } },
        );
      }

      const forbiddenRedirect = NextResponse.redirect(new URL("/", request.url));
      forbiddenRedirect.headers.set("Content-Security-Policy", csp);
      return forbiddenRedirect;
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
