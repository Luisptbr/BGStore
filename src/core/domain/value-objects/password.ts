import { DomainError } from "@core/domain/errors/domain-error";

const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 128;

/**
 * Validação de política de senha forte (OWASP).
 * Limita tamanho máximo em 128 chars para prevenir DoS em rotinas de hashing.
 * Desenvolvedor: Luis "BG"
 */
export class Password {
  private readonly plainValue: string;

  private constructor(plain: string) {
    this.plainValue = plain;
  }

  public static create(raw: string): Password {
    if (raw.length < MIN_PASSWORD_LENGTH) {
      throw new DomainError(
        `A senha deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`,
        "WEAK_PASSWORD",
      );
    }

    if (raw.length > MAX_PASSWORD_LENGTH) {
      throw new DomainError(
        `A senha deve ter no máximo ${MAX_PASSWORD_LENGTH} caracteres.`,
        "PASSWORD_TOO_LONG",
      );
    }

    const hasLower = /[a-z]/.test(raw);
    const hasUpper = /[A-Z]/.test(raw);
    const hasDigit = /\d/.test(raw);
    const hasSpecial = /[^A-Za-z0-9]/.test(raw);

    if (!hasLower || !hasUpper || !hasDigit || !hasSpecial) {
      throw new DomainError(
        "A senha deve conter letras maiúsculas, minúsculas, números e ao menos um caractere especial.",
        "WEAK_PASSWORD",
      );
    }

    return new Password(raw);
  }

  public get value(): string {
    return this.plainValue;
  }
}
