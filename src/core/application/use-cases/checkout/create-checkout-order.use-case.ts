import crypto from "node:crypto";
import type { IAuditLogRepository, IUserRepository } from "@core/application/ports/auth.ports";
import type { ICartRepository } from "@core/application/ports/cart.ports";
import type {
  GatewayPaymentCreationResult,
  IAddressRepository,
  IOrderRepository,
  IPaymentGateway,
  OrderRecord,
  PaymentMethodValue,
} from "@core/application/ports/checkout.ports";
import type {
  IRateLimiter,
  ITurnstileVerifier,
} from "@core/application/ports/security.ports";
import type { ValidateCouponUseCase } from "@core/application/use-cases/coupons/validate-coupon.use-case";
import type { CalculateShippingUseCase } from "@core/application/use-cases/shipping/calculate-shipping.use-case";
import {
  EmailNotVerifiedError,
  RateLimitExceededError,
  TurnstileRequiredError,
  TurnstileVerificationFailedError,
  UnauthorizedError,
} from "@core/domain/errors/auth-errors";
import { DomainError } from "@core/domain/errors/domain-error";
import { Money } from "@core/domain/value-objects/money";
import { RATE_LIMIT_POLICIES, RISK_THRESHOLDS } from "@infra/security/rate-limiter";

const PIX_EXPIRATION_MS = 30 * 60 * 1000; // 30 minutos
const BOLETO_EXPIRATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 dias
const CARD_EXPIRATION_MS = 30 * 60 * 1000;

export interface CreateCheckoutOrderInput {
  userId: string;
  addressId: string;
  shippingServiceId: string;
  paymentMethod: PaymentMethodValue;
  couponCode?: string;
  cardToken?: string;
  installments?: number;
  idempotencyKey: string;
  turnstileToken?: string;
  ipAddress: string;
}

export interface CreateCheckoutOrderOutput {
  order: OrderRecord;
  payment: GatewayPaymentCreationResult;
}

export interface CreateCheckoutOrderDeps {
  userRepo: IUserRepository;
  cartRepo: ICartRepository;
  addressRepo: IAddressRepository;
  orderRepo: IOrderRepository;
  auditLogRepo: IAuditLogRepository;
  validateCoupon: ValidateCouponUseCase;
  calculateShipping: CalculateShippingUseCase;
  paymentGateway: IPaymentGateway;
  rateLimiter: IRateLimiter;
  turnstileVerifier: ITurnstileVerifier;
  expectedHostname?: string;
  nowProvider?: () => Date;
}

function generateOrderNumber(now: Date): string {
  const year = now.getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CHB-${year}-${suffix}`;
}

/**
 * Checkout Zero Trust:
 * - Exige usuário ativo com emailVerified !== null
 * - Ativa Turnstile condicionalmente em burst de requisições ou histórico de cupons inválidos
 * - Recalcula 100% dos preços, cupom e frete no servidor (ignora valores do frontend)
 * - Reserva estoque e cupom atomicamente (proteção contra race condition / overselling)
 * - Compensa automaticamente (libera reserva) se o gateway de pagamento falhar
 * Desenvolvedor: Luis "BG"
 */
export class CreateCheckoutOrderUseCase {
  private readonly nowProvider: () => Date;

  constructor(private readonly deps: CreateCheckoutOrderDeps) {
    this.nowProvider = deps.nowProvider ?? (() => new Date());
  }

  public async execute(input: CreateCheckoutOrderInput): Promise<CreateCheckoutOrderOutput> {
    const rateCheck = await this.deps.rateLimiter.consume(
      `checkout:user:${input.userId}`,
      RATE_LIMIT_POLICIES.checkoutPerUser.limit,
      RATE_LIMIT_POLICIES.checkoutPerUser.windowSeconds,
    );

    if (!rateCheck.allowed) {
      throw new RateLimitExceededError(rateCheck.retryAfterSeconds);
    }

    // Motor de risco condicional para Anti-Bot no Checkout
    const [burstCount, invalidCouponCount] = await Promise.all([
      this.deps.rateLimiter.incrementRiskCounter(
        `checkout:burst:${input.userId}`,
        RISK_THRESHOLDS.checkoutBurstWindowSeconds,
      ),
      this.deps.rateLimiter.getRiskCount(`coupon:invalid:${input.ipAddress}`),
    ]);

    const requiresCaptcha =
      burstCount > RISK_THRESHOLDS.checkoutBurstCaptchaThreshold ||
      invalidCouponCount >= RISK_THRESHOLDS.couponCaptchaAfterInvalid;

    if (requiresCaptcha) {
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

    const user = await this.deps.userRepo.findById(input.userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedError("Conta indisponível para compra.");
    }

    if (!user.emailVerified) {
      throw new EmailNotVerifiedError();
    }

    // Idempotência: retorna pedido já criado caso cliente reenvie a mesma chave
    const existingOrder = await this.deps.orderRepo.findByIdempotencyKey(
      user.id,
      input.idempotencyKey,
    );
    if (existingOrder) {
      return {
        order: existingOrder,
        payment: {
          externalPaymentId: existingOrder.externalPaymentId ?? "",
          provider: existingOrder.paymentProvider,
          status: existingOrder.paymentStatus,
        },
      };
    }

    const cart = await this.deps.cartRepo.findByUserId(user.id);
    if (!cart || !cart.id || cart.items.length === 0) {
      throw new DomainError("Sua sacola está vazia.", "EMPTY_CART", 400);
    }

    // Validação de endereço pertencente estritamente ao usuário autenticado (anti-IDOR)
    const address = await this.deps.addressRepo.findByIdForUser(input.addressId, user.id);
    if (!address) {
      throw new DomainError("Endereço de entrega não encontrado.", "ADDRESS_NOT_FOUND", 404);
    }

    // Recálculo de frete 100% server-side com peso/dimensões reais dos itens do banco
    const shippingQuotes = await this.deps.calculateShipping.execute({
      destinationZip: address.zipCode,
      items: cart.items,
    });

    const chosenShipping = shippingQuotes.find(
      (quote) => quote.serviceId === input.shippingServiceId,
    );
    if (!chosenShipping) {
      throw new DomainError(
        "Modalidade de frete inválida ou indisponível para este CEP.",
        "INVALID_SHIPPING_SERVICE",
        400,
      );
    }

    // Recálculo do subtotal usando os preços atuais do banco
    const subtotalMoney = cart.items.reduce(
      (acc, item) => acc.add(Money.fromCents(item.unitPriceCents).multiply(item.quantity)),
      Money.zero(),
    );

    // Validação server-side do cupom (se enviado)
    let couponId: string | null = null;
    let couponCodeSnapshot: string | null = null;
    let discountMoney = Money.zero();

    if (input.couponCode?.trim()) {
      const evaluated = await this.deps.validateCoupon.execute({
        code: input.couponCode,
        subtotalCents: subtotalMoney.cents,
        userId: user.id,
        ipAddress: input.ipAddress,
        turnstileToken: input.turnstileToken,
      });
      couponId = evaluated.couponId;
      couponCodeSnapshot = evaluated.code;
      discountMoney = Money.fromCents(evaluated.discountCents);
    }

    const shippingMoney = Money.fromCents(chosenShipping.priceCents);
    const totalMoney = subtotalMoney.subtractClamped(discountMoney).add(shippingMoney);

    const now = this.nowProvider();
    const expirationDelta =
      input.paymentMethod === "BOLETO"
        ? BOLETO_EXPIRATION_MS
        : input.paymentMethod === "PIX"
          ? PIX_EXPIRATION_MS
          : CARD_EXPIRATION_MS;
    const paymentExpiresAt = new Date(now.getTime() + expirationDelta);

    // Transação atômica no PostgreSQL: reserva estoque + trava cupom + cria pedido
    const order = await this.deps.orderRepo.createOrderWithAtomicReservation({
      orderNumber: generateOrderNumber(now),
      userId: user.id,
      paymentMethod: input.paymentMethod,
      paymentProvider: this.deps.paymentGateway.providerName,
      idempotencyKey: input.idempotencyKey,
      subtotalCents: subtotalMoney.cents,
      discountCents: discountMoney.cents,
      shippingCents: shippingMoney.cents,
      totalCents: totalMoney.cents,
      couponId,
      couponCodeSnapshot,
      shippingCarrier: chosenShipping.carrier,
      shippingService: chosenShipping.serviceName,
      shippingEstimatedDays: chosenShipping.estimatedDays,
      shippingAddressSnapshot: {
        label: address.label,
        recipient: address.recipient,
        zipCode: address.zipCode,
        street: address.street,
        number: address.number,
        complement: address.complement,
        neighborhood: address.neighborhood,
        city: address.city,
        state: address.state,
      },
      paymentExpiresAt,
      items: cart.items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId,
        productNameSnapshot: item.productName,
        variantSkuSnapshot: item.sku,
        sizeSnapshot: item.size,
        colorSnapshot: item.colorName,
        imageUrlSnapshot: item.imageUrl,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        totalPriceCents: Money.fromCents(item.unitPriceCents).multiply(item.quantity).cents,
      })),
    });

    // Criação do pagamento fora da transação do banco, com compensação em caso de falha
    try {
      const payment = await this.deps.paymentGateway.createPayment({
        orderId: order.id,
        orderNumber: order.orderNumber,
        idempotencyKey: input.idempotencyKey,
        amountCents: order.totalCents,
        paymentMethod: input.paymentMethod,
        payerEmail: user.email,
        payerName: user.name,
        cardToken: input.cardToken,
        installments: input.installments,
        expiresAt: paymentExpiresAt,
      });

      await this.deps.orderRepo.attachExternalPayment(order.id, payment.externalPaymentId);
      await this.deps.cartRepo.clearCart(cart.id);

      await this.deps.auditLogRepo.log({
        actorId: user.id,
        action: "ORDER_CREATED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          totalCents: order.totalCents,
          paymentMethod: order.paymentMethod,
        },
        ipAddress: input.ipAddress,
      });

      return {
        order: { ...order, externalPaymentId: payment.externalPaymentId },
        payment,
      };
    } catch (gatewayError) {
      // Compensação imediata: libera estoque reservado e estorna uso do cupom
      await this.deps.orderRepo.cancelPendingOrderAndReleaseStock(
        order.id,
        "CANCELLED",
        "CANCELLED",
        this.nowProvider(),
      );

      await this.deps.auditLogRepo.log({
        actorId: user.id,
        action: "CHECKOUT_GATEWAY_COMPENSATED",
        entityType: "Order",
        entityId: order.id,
        ipAddress: input.ipAddress,
      });

      throw gatewayError;
    }
  }
}
