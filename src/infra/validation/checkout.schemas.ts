import { z } from "zod";

/**
 * Schemas Zod estritos para Endereços e Checkout Zero Trust.
 * Observe que NENHUM campo de preço, desconto ou frete é aceito do frontend.
 * Desenvolvedor: Luis "BG"
 */

export const createAddressSchema = z.object({
  label: z.string().trim().min(2, "Informe um apelido (ex: Casa).").max(60),
  recipient: z.string().trim().min(2, "Informe o destinatário.").max(120),
  zipCode: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v.length === 8, "CEP deve conter 8 dígitos."),
  street: z.string().trim().min(2).max(200),
  number: z.string().trim().min(1).max(20),
  complement: z.string().trim().max(120).optional(),
  neighborhood: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(120),
  state: z
    .string()
    .trim()
    .length(2, "Informe a sigla do estado (ex: SP).")
    .transform((s) => s.toUpperCase()),
  isDefault: z.boolean().optional(),
});

export const createCheckoutSchema = z
  .object({
    addressId: z.string().uuid("Endereço inválido."),
    shippingServiceId: z.string().trim().min(2).max(80),
    paymentMethod: z.enum(["PIX", "CREDIT_CARD", "BOLETO"]),
    couponCode: z.string().trim().max(40).optional(),
    cardToken: z.string().trim().max(256).optional(),
    installments: z.number().int().min(1).max(12).optional(),
    idempotencyKey: z.string().trim().min(12).max(128),
    turnstileToken: z.string().trim().optional(),
  })
  .strict();
