import { DomainError } from "@core/domain/errors/domain-error";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 160;

/**
 * Value Object para slugs URL-safe (produtos e coleções streetwear).
 * Desenvolvedor: Luis "BG"
 */
export class Slug {
  private readonly slugValue: string;

  private constructor(value: string) {
    this.slugValue = value;
  }

  public static fromText(input: string): Slug {
    const normalized = input
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/-{2,}/g, "-");

    return Slug.create(normalized);
  }

  public static create(raw: string): Slug {
    const trimmed = raw.trim().toLowerCase();

    if (
      trimmed.length === 0 ||
      trimmed.length > MAX_SLUG_LENGTH ||
      !SLUG_REGEX.test(trimmed)
    ) {
      throw new DomainError("Slug inválido.", "INVALID_SLUG");
    }

    return new Slug(trimmed);
  }

  public get value(): string {
    return this.slugValue;
  }

  public toString(): string {
    return this.slugValue;
  }
}
