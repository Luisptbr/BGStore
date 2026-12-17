import { afterEach, describe, expect, it } from "vitest";
import { getServerEnv, resetServerEnvCache } from "@infra/config/env";
import { createRateLimiter } from "@infra/factories/rate-limiter.factory";
import { InMemoryRateLimiter } from "@infra/security/rate-limiter";

const ORIGINAL_ENV = { ...process.env };

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
  resetServerEnvCache();
}

describe("configuração de ambiente para deploy na Vercel", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("resolve APP_URL a partir de VERCEL_PROJECT_PRODUCTION_URL quando APP_URL não está definida", () => {
    delete process.env.APP_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "bgstore.vercel.app";
    process.env.DATABASE_URL = "postgresql://user:pass@host/db";
    process.env.JWT_ACCESS_SECRET = "a".repeat(64);
    delete process.env.REDIS_URL;

    const env = getServerEnv();
    expect(env.APP_URL).toBe("https://bgstore.vercel.app");
    expect(env.REDIS_URL).toBe("");
  });

  it("usa fallback InMemoryRateLimiter na Vercel quando REDIS_URL está ausente", () => {
    process.env.VERCEL = "1";
    delete process.env.REDIS_URL;

    const limiter = createRateLimiter();
    expect(limiter).toBeInstanceOf(InMemoryRateLimiter);
  });
});
