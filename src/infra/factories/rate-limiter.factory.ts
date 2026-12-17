import type { IRateLimiter } from "@core/application/ports/security.ports";
import { getRedisClient, hasConfiguredRedis } from "@infra/cache/redis";
import { InMemoryRateLimiter, RedisRateLimiter } from "@infra/security/rate-limiter";

const globalForRateLimiter = globalThis as unknown as {
  memoryRateLimiter: InMemoryRateLimiter | undefined;
  warnedMissingRedis: boolean | undefined;
};

/**
 * Seleciona Redis distribuído quando `REDIS_URL` está configurada (Docker ou Upstash).
 * Em deploys serverless iniciais na Vercel sem `REDIS_URL`, faz fallback controlado para
 * `InMemoryRateLimiter` para evitar falha 500 de conexão em localhost:6379.
 * Desenvolvedor: Luis "BG"
 */
export function createRateLimiter(): IRateLimiter {
  if (hasConfiguredRedis() || process.env.VERCEL !== "1") {
    return new RedisRateLimiter(getRedisClient());
  }

  if (!globalForRateLimiter.warnedMissingRedis) {
    globalForRateLimiter.warnedMissingRedis = true;
    console.warn(
      "[RateLimiter] REDIS_URL não configurada na Vercel. Usando fallback em memória por instância; configure Upstash Redis para produção real.",
    );
  }

  if (!globalForRateLimiter.memoryRateLimiter) {
    globalForRateLimiter.memoryRateLimiter = new InMemoryRateLimiter();
  }

  return globalForRateLimiter.memoryRateLimiter;
}
