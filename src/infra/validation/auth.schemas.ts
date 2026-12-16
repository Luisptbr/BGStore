import { z } from "zod";

/**
 * Schemas Zod estritos para validação de entrada nas rotas de autenticação.
 * Desenvolvedor: Luis "BG"
 */

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome completo.").max(120),
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
  password: z.string().min(10, "A senha deve ter no mínimo 10 caracteres.").max(128),
  turnstileToken: z.string().trim().min(1, "Complete a verificação anti-bot."),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, "Token inválido.").max(256),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
  turnstileToken: z.string().trim().min(1, "Complete a verificação anti-bot."),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
  password: z.string().min(1, "Informe sua senha.").max(128),
  turnstileToken: z.string().trim().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
  turnstileToken: z.string().trim().min(1, "Complete a verificação anti-bot."),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, "Token inválido.").max(256),
  newPassword: z.string().min(10, "A nova senha deve ter no mínimo 10 caracteres.").max(128),
});
