import { DomainError } from "@core/domain/errors/domain-error";

const EMAIL_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

const MAX_EMAIL_LENGTH = 254;

/**
 * Value Object imutável para endereço de e-mail normalizado e seguro contra CRLF injection.
 * Desenvolvedor: Luis "BG"
 */
export class Email {
  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  public static create(raw: string): Email {
    if (/[\r\n]/.test(raw)) {
      throw new DomainError("Endereço de e-mail contém caracteres inválidos.", "INVALID_EMAIL");
    }

    const normalized = raw.trim().toLowerCase();

    if (
      normalized.length === 0 ||
      normalized.length > MAX_EMAIL_LENGTH ||
      !EMAIL_REGEX.test(normalized)
    ) {
      throw new DomainError("Endereço de e-mail inválido.", "INVALID_EMAIL");
    }

    return new Email(normalized);
  }

  public get value(): string {
    return this.normalizedValue;
  }

  public equals(other: Email): boolean {
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.normalizedValue;
  }
}
