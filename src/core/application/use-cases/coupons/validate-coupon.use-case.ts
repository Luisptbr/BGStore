import type { CouponRecord, ICouponRepository } from "@core/application/ports/cart.ports";
import type {
  IRateLimiter,
  ITurnstileVerifier,
} from "@core/application/ports/security.ports";
import {
  RateLimitExceededError,
  TurnstileRequiredError,
  TurnstileVerificationFailedError,
} from "@core/domain/errors/auth-errors";
import { DomainError } from "@core/domain/errors/domain-error";
import { Money } from "@core/domain/value-objects/money";
import { RATE_LIMIT_POLICIES, RISK_THRESHOLDS } from "@infra/security/rate-limiter";

export interface EvaluateCouponInput {
  code: string;
  subtotalCents: number;
  userId?: string | null;
  ipAddress: string;
  turnstileToken?: string;
}

export interface EvaluatedCouponOutput {
  couponId: string;
  code: string;
  description: string | null;
  discountType: CouponRecord["discountType"];
  discountValue: number;
  discountCents: number;
  finalSubtotalCents: number;
}

export interface ValidateCouponDeps {
  couponRepo: ICouponRepository;
  rateLimiter: IRateLimiter;
  turnstileVerifier: ITurnstileVerifier;
  expectedHostname?: string;
  nowProvider?: () => Date;
}

/**
 * Calcula desconto exato de um cupom em centavos usando Value Object Money.
 * Função pura reutilizada tanto na pré-visualização da sacola quanto no recálculo do Checkout.
 */
export function calculateCouponDiscountCents(coupon: CouponRecord, subtotalCents: number): number {
  const subtotal = Money.fromCents(subtotalCents);

  if (coupon.discountType === "PERCENTAGE") {
    const cap =
      coupon.maxDiscountCents !== null ? Money.fromCents(coupon.maxDiscountCents) : undefined;
    return subtotal.applyPercentageDiscount(coupon.discountValue, cap).cents;
  }

  return Math.min(coupon.discountValue, subtotal.cents);
}

/**
 * Validação 100% server-side de cupom com Rate Limit e gatilho condicional de Turnstile
 * após múltiplas tentativas inválidas (proteção contra enumeração/brute-force de cupons).
 * Desenvolvedor: Luis "BG"
 */
export class ValidateCouponUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: ValidateCouponDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: EvaluateCouponInput): Promise<EvaluatedCouponOutput> {
    const rateCheck = await this.deps.rateLimiter.consume(
      `coupon:ip:${input.ipAddress}`,
      RATE_LIMIT_POLICIES.couponValidatePerIp.limit,
      RATE_LIMIT_POLICIES.couponValidatePerIp.windowSeconds,
    );

    if (!rateCheck.allowed) {
      throw new RateLimitExceededError(rateCheck.retryAfterSeconds);
    }

    const riskKey = `coupon:invalid:${input.ipAddress}`;
    const invalidAttempts = await this.deps.rateLimiter.getRiskCount(riskKey);

    if (invalidAttempts >= RISK_THRESHOLDS.couponCaptchaAfterInvalid) {
      if (!input.turnstileToken?.trim()) {
        throw new TurnstileRequiredError();
      }

      const captcha = await this.deps.turnstileVerifier.verify({
        token: input.turnstileToken,
        remoteIp: input.ipAddress,
        expectedAction: "checkout",
        expectedHostname: this.deps.expectedHostname,
      });

      if (!captcha.success) {
        throw new TurnstileVerificationFailedError();
      }
    }

    const normalizedCode = input.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(normalizedCode)) {
      await this.registerInvalidAttempt(riskKey);
      throw new DomainError("Cupom inválido ou não encontrado.", "INVALID_COUPON", 400);
    }

    const coupon = await this.deps.couponRepo.findByCode(normalizedCode);
    if (!coupon || !coupon.isActive) {
      await this.registerInvalidAttempt(riskKey);
      throw new DomainError("Cupom inválido ou inativo.", "INVALID_COUPON", 400);
    }

    const now = this.nowProvider();
    if (coupon.startsAt && coupon.startsAt.getTime() > now.getTime()) {
      await this.registerInvalidAttempt(riskKey);
      throw new DomainError("Este cupom ainda não está vigente.", "COUPON_NOT_STARTED", 400);
    }

    if (coupon.expiresAt && coupon.expiresAt.getTime() <= now.getTime()) {
      await this.registerInvalidAttempt(riskKey);
      throw new DomainError("Este cupom já expirou.", "COUPON_EXPIRED", 400);
    }

    if (coupon.maxUses !== null && coupon.currentUses >= coupon.maxUses) {
      throw new DomainError("Este cupom atingiu o limite máximo de usos.", "COUPON_EXHAUSTED", 400);
    }

    if (input.subtotalCents < coupon.minOrderCents) {
      const minFormatted = Money.fromCents(coupon.minOrderCents).formatBRL();
      throw new DomainError(
        `Pedido mínimo de ${minFormatted} para utilizar este cupom.`,
        "COUPON_MIN_ORDER_NOT_MET",
        400,
      );
    }

    if (input.userId) {
      const userUses = await this.deps.couponRepo.countUserRedemptions(coupon.id, input.userId);
      if (userUses >= coupon.maxUsesPerUser) {
        throw new DomainError(
          "Você já atingiu o limite de usos para este cupom.",
          "COUPON_USER_LIMIT_REACHED",
          400,
        );
      }
    }

    const discountCents = calculateCouponDiscountCents(coupon, input.subtotalCents);
    const finalSubtotalCents = Money.fromCents(input.subtotalCents)
      .subtractClamped(Money.fromCents(discountCents))
      .cents;

    return {
      couponId: coupon.id,
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountCents,
      finalSubtotalCents,
    };
  }

  private async registerInvalidAttempt(riskKey: string): Promise<void> {
    await this.deps.rateLimiter.incrementRiskCounter(
      riskKey,
      RISK_THRESHOLDS.couponRiskWindowSeconds,
    );
  }
}
