import { CreateCheckoutOrderUseCase } from "@core/application/use-cases/checkout/create-checkout-order.use-case";
import {
  ExpirePendingOrdersUseCase,
  ProcessPaymentWebhookUseCase,
} from "@core/application/use-cases/checkout/process-payment-webhook.use-case";
import { ValidateCouponUseCase } from "@core/application/use-cases/coupons/validate-coupon.use-case";
import { CalculateShippingUseCase } from "@core/application/use-cases/shipping/calculate-shipping.use-case";
import { getRedisClient } from "@infra/cache/redis";
import { getServerEnv } from "@infra/config/env";
import { prisma } from "@infra/database/prisma";
import {
  PrismaAuditLogRepository,
  PrismaUserRepository,
} from "@infra/database/repositories/prisma-auth.repositories";
import {
  PrismaCartRepository,
  PrismaCouponRepository,
} from "@infra/database/repositories/prisma-cart.repositories";
import {
  PrismaAddressRepository,
  PrismaOrderRepository,
  PrismaWebhookEventRepository,
} from "@infra/database/repositories/prisma-checkout.repositories";
import { MercadoPagoPaymentGateway } from "@infra/payment/mercadopago.gateway";
import { RedisRateLimiter } from "@infra/security/rate-limiter";
import { CloudflareTurnstileVerifier } from "@infra/security/turnstile-verifier";
import { MelhorEnvioShippingProvider } from "@infra/shipping/melhor-envio.provider";

/**
 * Composition Root de Checkout, Pagamentos e Webhooks.
 * Desenvolvedor: Luis "BG"
 */
export function createCheckoutServices() {
  const env = getServerEnv();
  const isProduction = env.NODE_ENV === "production";
  const expectedHostname = isProduction ? new URL(env.APP_URL).hostname : undefined;

  const userRepo = new PrismaUserRepository(prisma);
  const cartRepo = new PrismaCartRepository(prisma);
  const couponRepo = new PrismaCouponRepository(prisma);
  const addressRepo = new PrismaAddressRepository(prisma);
  const orderRepo = new PrismaOrderRepository(prisma);
  const webhookRepo = new PrismaWebhookEventRepository(prisma);
  const auditLogRepo = new PrismaAuditLogRepository(prisma);

  const rateLimiter = new RedisRateLimiter(getRedisClient());
  const turnstileVerifier = new CloudflareTurnstileVerifier(env.TURNSTILE_SECRET_KEY);

  const shippingProvider = new MelhorEnvioShippingProvider({
    token: process.env.MELHOR_ENVIO_TOKEN,
    sandbox: process.env.MELHOR_ENVIO_SANDBOX !== "false",
    allowLocalFallback: !isProduction,
  });

  const paymentGateway = new MercadoPagoPaymentGateway({
    accessToken: process.env.MERCADOPAGO_ACCESS_TOKEN,
    allowLocalSandboxMock: !isProduction,
  });

  const validateCoupon = new ValidateCouponUseCase({
    couponRepo,
    rateLimiter,
    turnstileVerifier,
    expectedHostname,
  });

  const calculateShipping = new CalculateShippingUseCase(
    shippingProvider,
    process.env.MELHOR_ENVIO_ORIGIN_ZIP ?? "01001000",
  );

  return {
    env,
    isProduction,
    addressRepo,
    orderRepo,
    createCheckoutOrder: new CreateCheckoutOrderUseCase({
      userRepo,
      cartRepo,
      addressRepo,
      orderRepo,
      auditLogRepo,
      validateCoupon,
      calculateShipping,
      paymentGateway,
      rateLimiter,
      turnstileVerifier,
      expectedHostname,
    }),
    processPaymentWebhook: new ProcessPaymentWebhookUseCase({
      orderRepo,
      webhookRepo,
      paymentGateway,
      auditLogRepo,
    }),
    expirePendingOrders: new ExpirePendingOrdersUseCase(orderRepo, auditLogRepo),
  };
}
