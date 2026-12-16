import { z } from "zod";

export const addCartItemSchema = z.object({
  variantId: z.string().uuid("Identificador de variação inválido."),
  quantity: z.number().int().min(1).max(10),
});

export const updateCartItemSchema = z.object({
  variantId: z.string().uuid("Identificador de variação inválido."),
  quantity: z.number().int().min(0).max(10),
});

export const removeCartItemSchema = z.object({
  variantId: z.string().uuid("Identificador de variação inválido."),
});

export const quoteShippingSchema = z.object({
  zipCode: z.string().trim().min(8).max(9),
});

export const validateCouponSchema = z.object({
  code: z.string().trim().min(2).max(40),
  turnstileToken: z.string().trim().optional(),
});
