import { describe, expect, it, vi } from "vitest";
import {
  InMemoryRateLimiter,
  RedisRateLimiter,
  type IRedisEvalClient,
} from "@infra/security/rate-limiter";

describe("InMemoryRateLimiter", () => {
  it("deve permitir requisições dentro do limite e bloquear quando exceder", async () => {
    let now = 1_700_000_000_000;
    const limiter = new InMemoryRateLimiter(() => now);

    const r1 = await limiter.consume("login:127.0.0.1", 2, 60);
    const r2 = await limiter.consume("login:127.0.0.1", 2, 60);
    const r3 = await limiter.consume("login:127.0.0.1", 2, 60);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBe(60);

    // Avança o relógio além da janela de 60s
    now += 61_000;
    const r4 = await limiter.consume("login:127.0.0.1", 2, 60);
    expect(r4.allowed).toBe(true);
    expect(r4.remaining).toBe(1);
  });

  it("deve incrementar, consultar e resetar contadores de risco do motor Anti-Bot", async () => {
    const limiter = new InMemoryRateLimiter();

    expect(await limiter.getRiskCount("login:email:abc")).toBe(0);
    expect(await limiter.incrementRiskCounter("login:email:abc", 900)).toBe(1);
    expect(await limiter.incrementRiskCounter("login:email:abc", 900)).toBe(2);
    expect(await limiter.getRiskCount("login:email:abc")).toBe(2);

    await limiter.resetRiskCounter("login:email:abc");
    expect(await limiter.getRiskCount("login:email:abc")).toBe(0);
  });
});

describe("RedisRateLimiter", () => {
  it("deve delegar incremento atômico ao script Lua e mapear resultado", async () => {
    const evalMock = vi.fn().mockResolvedValueOnce([3, 45]);
    const redisMock: IRedisEvalClient = {
      eval: evalMock,
      get: vi.fn().mockResolvedValue("4"),
      del: vi.fn().mockResolvedValue(1),
    };

    const limiter = new RedisRateLimiter(redisMock, "test:");
    const result = await limiter.consume("register:1.2.3.4", 2, 60);

    expect(evalMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      allowed: false,
      limit: 2,
      remaining: 0,
      retryAfterSeconds: 45,
    });
    expect(await limiter.getRiskCount("login:1.2.3.4")).toBe(4);
  });
});
