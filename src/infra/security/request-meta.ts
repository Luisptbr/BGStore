import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  AccountLockedError,
  RateLimitExceededError,
} from "@core/domain/errors/auth-errors";
import { DomainError } from "@core/domain/errors/domain-error";
import type { SecureCookieDescriptor } from "@infra/security/cookie-manager";

/**
 * Utilitários HTTP seguros para Route Handlers (extração de IP, cookies e tratamento de erros).
 * Desenvolvedor: Luis "BG"
 */
export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    return cfIp.slice(0, 45);
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first.slice(0, 45);
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.slice(0, 45);
  }

  return "127.0.0.1";
}

export function extractUserAgent(request: Request): string | undefined {
  const ua = request.headers.get("user-agent")?.trim();
  return ua ? ua.slice(0, 512) : undefined;
}

export function attachCookies(
  response: NextResponse,
  cookies: SecureCookieDescriptor[],
): NextResponse {
  for (const cookie of cookies) {
    response.cookies.set(cookie.name, cookie.value, {
      httpOnly: cookie.httpOnly,
      secure: cookie.secure,
      sameSite: cookie.sameSite,
      path: cookie.path,
      maxAge: cookie.maxAge,
    });
  }

  return response;
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Dados inválidos na requisição.",
          details: error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  if (error instanceof RateLimitExceededError || error instanceof AccountLockedError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          retryAfterSeconds: error.retryAfterSeconds,
        },
      },
      {
        status: error.httpStatus,
        headers: {
          "Retry-After": String(error.retryAfterSeconds),
        },
      },
    );
  }

  if (error instanceof DomainError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: error.httpStatus },
    );
  }

  console.error("[ChatubaStore API Error]", error);

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Erro interno ao processar sua solicitação.",
      },
    },
    { status: 500 },
  );
}
