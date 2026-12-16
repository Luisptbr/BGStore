import type {
  IRateLimiter,
  RateLimitResult,
} from "@core/application/ports/security.ports";

/**
 * Políticas centralizadas de Rate Limit e gatilhos de risco Anti-Bot.
 * Desenvolvedor: Luis "BG"
 */
export const RATE_LIMIT_POLICIES = {
  registerPerIp: { limit: 5, windowSeconds: 15 * 60 },
  loginPerIp: { limit: 15, windowSeconds: 15 * 60 },
  resendVerificationPerIp: { limit: 5, windowSeconds: 15 * 60 },
  resendCooldownPerEmail: { limit: 1, windowSeconds: 60 },
  forgotPasswordPerIp: { limit: 5, windowSeconds: 15 * 60 },
  couponValidatePerIp: { limit: 15, windowSeconds: 10 * 60 },
  checkoutPerUser: { limit: 10, windowSeconds: 60 },
} as const;

export const RISK_THRESHOLDS = {
  loginCaptchaAfterFailures: 3,
  loginLockoutAfterFailures: 10,
  loginRiskWindowSeconds: 15 * 60,
  couponCaptchaAfterInvalid: 3,
  couponRiskWindowSeconds: 10 * 60,
  checkoutBurstCaptchaThreshold: 5,
  checkoutBurstWindowSeconds: 60,
} as const;

/**
 * Interface mínima compatível com ioredis para facilitar testes unitários sem acoplamento.
 */
export interface IRedisEvalClient {
  eval(script: string, numKeys: number, ...args: (string | number)[]): Promise<unknown>;
  get(key: string): Promise<string | null>;
  del(key: string): Promise<number>;
}

/**
 * Script Lua atômico: incrementa contador e garante TTL apenas na criação da janela,
 * eliminando race conditions entre INCR e EXPIRE.
 */
const ATOMIC_FIXED_WINDOW_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
end
local ttl = redis.call("TTL", KEYS[1])
if ttl < 0 then
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
  ttl = tonumber(ARGV[1])
end
return { current, ttl }
`;

export class RedisRateLimiter implements IRateLimiter {
  private readonly redis: IRedisEvalClient;
  private readonly keyPrefix: string;

  constructor(redis: IRedisEvalClient, keyPrefix = "chatuba:rl:") {
    this.redis = redis;
    this.keyPrefix = keyPrefix;
  }

  public async consume(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<RateLimitResult> {
    const namespacedKey = `${this.keyPrefix}${key}`;
    const result = (await this.redis.eval(
      ATOMIC_FIXED_WINDOW_LUA,
      1,
      namespacedKey,
      windowSeconds,
    )) as [number, number];

    const currentCount = Number(result[0] ?? 0);
    const ttlSeconds = Math.max(1, Number(result[1] ?? windowSeconds));
    const allowed = currentCount <= limit;
    const remaining = Math.max(0, limit - currentCount);

    return {
      allowed,
      limit,
      remaining,
      retryAfterSeconds: allowed ? 0 : ttlSeconds,
    };
  }

  public async incrementRiskCounter(key: string, ttlSeconds: number): Promise<number> {
    const namespacedKey = `${this.keyPrefix}risk:${key}`;
    const result = (await this.redis.eval(
      ATOMIC_FIXED_WINDOW_LUA,
      1,
      namespacedKey,
      ttlSeconds,
    )) as [number, number];

    return Number(result[0] ?? 1);
  }

  public async getRiskCount(key: string): Promise<number> {
    const raw = await this.redis.get(`${this.keyPrefix}risk:${key}`);
    return raw ? Number.parseInt(raw, 10) || 0 : 0;
  }

  public async resetRiskCounter(key: string): Promise<void> {
    await this.redis.del(`${this.keyPrefix}risk:${key}`);
  }
}

interface CounterEntry {
  count: number;
  expiresAtMs: number;
}

/**
 * Implementação em memória determinística para testes unitários (com clock injetável).
 */
export class InMemoryRateLimiter implements IRateLimiter {
  private readonly store = new Map<string, CounterEntry>();
  private readonly nowProvider: () => number;

  constructor(nowProvider: () => number = () => Date.now()) {
    this.nowProvider = nowProvider;
  }

  public async consume(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<RateLimitResult> {
    const now = this.nowProvider();
    const existing = this.store.get(key);

    if (!existing || existing.expiresAtMs <= now) {
      this.store.set(key, {
        count: 1,
        expiresAtMs: now + windowSeconds * 1000,
      });

      const allowed = 1 <= limit;
      return {
        allowed,
        limit,
        remaining: Math.max(0, limit - 1),
        retryAfterSeconds: allowed ? 0 : windowSeconds,
      };
    }

    existing.count += 1;
    const allowed = existing.count <= limit;
    const retryAfterSeconds = allowed
      ? 0
      : Math.max(1, Math.ceil((existing.expiresAtMs - now) / 1000));

    return {
      allowed,
      limit,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSeconds,
    };
  }

  public async incrementRiskCounter(key: string, ttlSeconds: number): Promise<number> {
    const riskKey = `risk:${key}`;
    const now = this.nowProvider();
    const existing = this.store.get(riskKey);

    if (!existing || existing.expiresAtMs <= now) {
      this.store.set(riskKey, {
        count: 1,
        expiresAtMs: now + ttlSeconds * 1000,
      });
      return 1;
    }

    existing.count += 1;
    return existing.count;
  }

  public async getRiskCount(key: string): Promise<number> {
    const riskKey = `risk:${key}`;
    const existing = this.store.get(riskKey);

    if (!existing || existing.expiresAtMs <= this.nowProvider()) {
      return 0;
    }

    return existing.count;
  }

  public async resetRiskCounter(key: string): Promise<void> {
    this.store.delete(`risk:${key}`);
  }
}
