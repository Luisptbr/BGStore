import { CartUseCases } from "@core/application/use-cases/cart/cart.use-cases";
import { ValidateCouponUseCase } from "@core/application/use-cases/coupons/validate-coupon.use-case";
import { CalculateShippingUseCase } from "@core/application/use-cases/shipping/calculate-shipping.use-case";
import { getRedisClient } from "@infra/cache/redis";
import { getServerEnv } from "@infra/config/env";
import { prisma } from "@infra/database/prisma";
import {
  PrismaCartRepository,
  PrismaCouponRepository,
} from "@infra/database/repositories/prisma-cart.repositories";
import { RedisRateLimiter } from "@infra/security/rate-limiter";
import { CryptoTokenService } from "@infra/security/token-service";
import { CloudflareTurnstileVerifier } from "@infra/security/turnstile-verifier";
import { MelhorEnvioShippingProvider } from "@infra/shipping/melhor-envio.provider";

/**
 * Composition Root de Carrinho, Cupons e Frete.
 * Desenvolvedor: Luis "BG"
 */
export function createCartServices() {
  const env = getServerEnv();
  const isProduction = env.NODE_ENV === "production";
  const expectedHostname = isProduction ? new URL(env.APP_URL).hostname : undefined;

  const cartRepo = new PrismaCartRepository(prisma);
  const couponRepo = new PrismaCouponRepository(prisma);
  const tokenService = new CryptoTokenService(env.JWT_ACCESS_SECRET);
  const rateLimiter = new RedisRateLimiter(getRedisClient());
  const turnstileVerifier = new CloudflareTurnstileVerifier(env.TURNSTILE_SECRET_KEY);

  const shippingProvider = new MelhorEnvioShippingProvider({
    token: process.env.MELHOR_ENVIO_TOKEN,
    sandbox: process.env.MELHOR_ENVIO_SANDBOX !== "false",
    allowLocalFallback: !isProduction,
  });

  const originZip = process.env.MELHOR_ENVIO_ORIGIN_ZIP ?? "01001000";

  return {
    env,
    isProduction,
    tokenService,
    cartUseCases: new CartUseCases(cartRepo),
    validateCoupon: new ValidateCouponUseCase({
      couponRepo,
      rateLimiter,
      turnstileVerifier,
      expectedHostname,
    }),
    calculateShipping: new CalculateShippingUseCase(shippingProvider, originZip),
  };
}
