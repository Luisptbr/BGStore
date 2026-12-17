import { z } from "zod";

/**
 * Validação centralizada das variáveis de ambiente com Zod (Fail-Fast).
 * Suporta automaticamente `VERCEL_URL` / `VERCEL_PROJECT_PRODUCTION_URL` em deploys serverless.
 * Desenvolvedor: Luis "BG"
 */
function resolveDefaultAppUrl(): string {
  const raw =
    process.env.APP_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();

  if (!raw) {
    return "http://localhost:3000";
  }

  return raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;
}

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url(),
  APP_NAME: z.string().min(1).default("Chatuba Store"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL é obrigatória."),
  REDIS_URL: z.string().optional().default(""),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET deve possuir ao menos 32 caracteres."),
  CPF_HASH_PEPPER: z
    .string()
    .min(16, "CPF_HASH_PEPPER deve possuir ao menos 16 caracteres.")
    .default("dev-cpf-pepper-trocar-em-producao"),
  PII_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "PII_ENCRYPTION_KEY deve conter 64 caracteres hex (32 bytes).")
    .default("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
  INTERNAL_CRON_SECRET: z
    .string()
    .min(16)
    .default("dev-cron-secret-trocar-em-producao"),
  CRON_SECRET: z.string().optional().default(""),

  TURNSTILE_SECRET_KEY: z.string().min(1).default("1x0000000000000000000000000000000AA"),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1).default("1x00000000000000000000AA"),

  EMAIL_PROVIDER: z.enum(["smtp", "resend"]).default("smtp"),
  EMAIL_FROM: z.string().min(3).default("Chatuba Store <nao-responda@chatubastore.com.br>"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  RESEND_API_KEY: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = serverEnvSchema.safeParse({
    ...process.env,
    APP_URL: resolveDefaultAppUrl(),
  });

  if (!parsed.success) {
    const missingFields = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");

    throw new Error(`Configuração de ambiente inválida: ${missingFields}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetServerEnvCache(): void {
  cachedEnv = null;
}
