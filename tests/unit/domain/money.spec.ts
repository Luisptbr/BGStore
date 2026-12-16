import { describe, expect, it } from "vitest";
import { DomainError } from "@core/domain/errors/domain-error";
import { Money } from "@core/domain/value-objects/money";

describe("Money Value Object", () => {
  it("deve criar valor válido em centavos e formatar em BRL", () => {
    const price = Money.fromCents(18990);

    expect(price.cents).toBe(18990);
    expect(price.formatBRL().replace(/\u00A0/g, " ")).toBe("R$ 189,90");
  });

  it("deve rejeitar valores negativos ou decimais em centavos", () => {
    expect(() => Money.fromCents(-10)).toThrow(DomainError);
    expect(() => Money.fromCents(19.5)).toThrow(DomainError);
  });

  it("deve somar, multiplicar e subtrair sem ficar negativo", () => {
    const unit = Money.fromCents(14990);
    const subtotal = unit.multiply(2);
    const shipping = Money.fromCents(2500);
    const total = subtotal.add(shipping);

    expect(subtotal.cents).toBe(29980);
    expect(total.cents).toBe(32480);
    expect(Money.fromCents(500).subtractClamped(Money.fromCents(900)).cents).toBe(0);
  });

  it("deve calcular desconto percentual respeitando teto máximo", () => {
    const subtotal = Money.fromCents(50000); // R$ 500,00
    const discountWithoutCap = subtotal.applyPercentageDiscount(15);
    const discountWithCap = subtotal.applyPercentageDiscount(15, Money.fromCents(5000));

    expect(discountWithoutCap.cents).toBe(7500); // R$ 75,00
    expect(discountWithCap.cents).toBe(5000); // Limitado a R$ 50,00
  });

  it("deve rejeitar percentual fora da faixa 0..100", () => {
    const subtotal = Money.fromCents(10000);

    expect(() => subtotal.applyPercentageDiscount(-1)).toThrow(DomainError);
    expect(() => subtotal.applyPercentageDiscount(101)).toThrow(DomainError);
  });
});
