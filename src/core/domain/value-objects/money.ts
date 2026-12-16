import { DomainError } from "@core/domain/errors/domain-error";

/**
 * Value Object imutável para valores monetários em centavos (BRL).
 * Elimina imprecisões de ponto flutuante em cálculos de carrinho, cupons e checkout.
 * Desenvolvedor: Luis "BG"
 */
export class Money {
  private readonly centsValue: number;

  private constructor(cents: number) {
    this.centsValue = cents;
  }

  public static fromCents(cents: number): Money {
    if (!Number.isInteger(cents)) {
      throw new DomainError(
        "Valor monetário em centavos deve ser um número inteiro.",
        "INVALID_MONEY_VALUE",
      );
    }

    if (cents < 0) {
      throw new DomainError(
        "Valor monetário não pode ser negativo.",
        "NEGATIVE_MONEY_VALUE",
      );
    }

    return new Money(cents);
  }

  public static zero(): Money {
    return new Money(0);
  }

  public get cents(): number {
    return this.centsValue;
  }

  public add(other: Money): Money {
    return Money.fromCents(this.centsValue + other.centsValue);
  }

  public subtractClamped(other: Money): Money {
    return Money.fromCents(Math.max(0, this.centsValue - other.centsValue));
  }

  public multiply(quantity: number): Money {
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new DomainError(
        "Quantidade para multiplicação monetária deve ser um inteiro não-negativo.",
        "INVALID_QUANTITY",
      );
    }

    return Money.fromCents(this.centsValue * quantity);
  }

  public applyPercentageDiscount(percentage: number, maxDiscount?: Money): Money {
    if (!Number.isInteger(percentage) || percentage < 0 || percentage > 100) {
      throw new DomainError(
        "Percentual de desconto deve ser um inteiro entre 0 e 100.",
        "INVALID_DISCOUNT_PERCENTAGE",
      );
    }

    const rawDiscount = Math.floor((this.centsValue * percentage) / 100);
    const cappedDiscount = maxDiscount
      ? Math.min(rawDiscount, maxDiscount.cents)
      : rawDiscount;

    return Money.fromCents(cappedDiscount);
  }

  public formatBRL(): string {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(this.centsValue / 100);
  }

  public equals(other: Money): boolean {
    return this.centsValue === other.centsValue;
  }
}
