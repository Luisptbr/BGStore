import { DomainError } from "@core/domain/errors/domain-error";

/**
 * Erros de autenticação, autorização e proteção anti-abuso da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */
export class InvalidCredentialsError extends DomainError {
  constructor() {
    super("E-mail ou senha inválidos.", "INVALID_CREDENTIALS", 401);
  }
}

export class EmailNotVerifiedError extends DomainError {
  constructor() {
    super(
      "Confirme seu endereço de e-mail antes de acessar sua conta ou finalizar compras.",
      "EMAIL_NOT_VERIFIED",
      403,
    );
  }
}

export class AccountLockedError extends DomainError {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(
      "Conta temporariamente bloqueada devido a múltiplas tentativas falhas. Tente novamente mais tarde.",
      "ACCOUNT_LOCKED",
      429,
    );
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class InvalidOrExpiredTokenError extends DomainError {
  constructor() {
    super("Link ou token inválido, já utilizado ou expirado.", "INVALID_OR_EXPIRED_TOKEN", 400);
  }
}

export class TokenReuseDetectedError extends DomainError {
  constructor() {
    super(
      "Sessão encerrada por motivo de segurança. Faça login novamente.",
      "TOKEN_REUSE_DETECTED",
      401,
    );
  }
}

export class TurnstileRequiredError extends DomainError {
  constructor() {
    super(
      "Verificação de segurança anti-bot obrigatória para continuar.",
      "TURNSTILE_REQUIRED",
      403,
    );
  }
}

export class TurnstileVerificationFailedError extends DomainError {
  constructor() {
    super(
      "Não foi possível validar a verificação anti-bot. Recarregue e tente novamente.",
      "TURNSTILE_FAILED",
      403,
    );
  }
}

export class RateLimitExceededError extends DomainError {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(
      "Muitas requisições em sequência. Aguarde alguns instantes e tente novamente.",
      "RATE_LIMIT_EXCEEDED",
      429,
    );
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = "Autenticação necessária para acessar este recurso.") {
    super(message, "UNAUTHORIZED", 401);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = "Você não possui permissão para executar esta ação.") {
    super(message, "FORBIDDEN", 403);
  }
}
