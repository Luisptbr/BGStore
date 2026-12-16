import Redis from "ioredis";

/**
 * Singleton do cliente Redis (Docker local no WSL Ubuntu ou Upstash TCP em produção).
 * Desenvolvedor: Luis "BG"
 */
const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

export function getRedisClient(): Redis {
  if (globalForRedis.redis) {
    return globalForRedis.redis;
  }

  const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";

  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: true,
  });

  if (process.env.NODE_ENV !== "production") {
    globalForRedis.redis = client;
  }

  return client;
}
