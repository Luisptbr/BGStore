import { z } from "zod";
import { CLOTHING_SIZES } from "@core/application/ports/catalog.ports";
import { ALLOWED_UPLOAD_FOLDERS } from "@infra/storage/cloudinary.service";

/**
 * Schemas Zod estritos para todas as operações do Painel Administrativo.
 * Desenvolvedor: Luis "BG"
 */

const safeImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      /^https:\/\/.+/.test(value) ||
      /^\/api\/v1\/uploads\/(products|banners)\/[a-f0-9-]{36}\.(jpg|png|webp|avif)$/i.test(value) ||
      /^\/brand\/[a-z0-9-]+\.(jpg|png|webp|avif)$/i.test(value),
    "URL da imagem deve ser HTTPS ou um arquivo enviado pelo painel.",
  );

export const adminCreateProductSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().max(180).optional(),
  shortDescription: z.string().trim().max(300).optional(),
  description: z.string().trim().min(10),
  artistName: z.string().trim().max(120).optional(),
  fabricComposition: z.string().trim().max(200).optional(),
  collectionId: z.string().uuid().nullable().optional(),
  basePriceCents: z.number().int().positive(),
  compareAtPriceCents: z.number().int().positive().nullable().optional(),
  weightGrams: z.number().int().min(50).max(30000).optional(),
  widthCm: z.number().int().min(5).max(100).optional(),
  heightCm: z.number().int().min(1).max(100).optional(),
  lengthCm: z.number().int().min(5).max(100).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED"]).optional(),
  isDrop: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  variants: z
    .array(
      z.object({
        sku: z.string().trim().min(3).max(64),
        size: z.enum(CLOTHING_SIZES),
        colorName: z.string().trim().min(2).max(60),
        colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor deve estar em formato #RRGGBB."),
        priceCents: z.number().int().positive().nullable().optional(),
        stockQuantity: z.number().int().min(0).max(100000),
      }),
    )
    .min(1),
  images: z
    .array(
      z.object({
        publicId: z.string().trim().min(1).max(255),
        url: safeImageUrlSchema,
        altText: z.string().trim().min(2).max(200),
        variantColor: z.string().trim().max(60).nullable().optional(),
        isPrimary: z.boolean().optional(),
        displayOrder: z.number().int().min(0).optional(),
      }),
    )
    .default([]),
});

export const adminUpdateProductSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  shortDescription: z.string().trim().max(300).nullable().optional(),
  description: z.string().trim().min(10).optional(),
  artistName: z.string().trim().max(120).nullable().optional(),
  fabricComposition: z.string().trim().max(200).nullable().optional(),
  collectionId: z.string().uuid().nullable().optional(),
  basePriceCents: z.number().int().positive().optional(),
  compareAtPriceCents: z.number().int().positive().nullable().optional(),
  weightGrams: z.number().int().min(50).max(30000).optional(),
  widthCm: z.number().int().min(5).max(100).optional(),
  heightCm: z.number().int().min(1).max(100).optional(),
  lengthCm: z.number().int().min(5).max(100).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "ARCHIVED"]).optional(),
  isDrop: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  variantStockUpdates: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        stockQuantity: z.number().int().min(0).max(100000),
        priceCents: z.number().int().positive().nullable().optional(),
      }),
    )
    .optional(),
  newVariants: z
    .array(
      z.object({
        sku: z.string().trim().min(3).max(64),
        size: z.enum(CLOTHING_SIZES),
        colorName: z.string().trim().min(2).max(60),
        colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor deve estar em formato #RRGGBB."),
        priceCents: z.number().int().positive().nullable().optional(),
        stockQuantity: z.number().int().min(0).max(100000),
      }),
    )
    .optional(),
  images: z
    .array(
      z.object({
        publicId: z.string().trim().min(1).max(255),
        url: safeImageUrlSchema,
        altText: z.string().trim().min(2).max(200),
        variantColor: z.string().trim().max(60).nullable().optional(),
        isPrimary: z.boolean().optional(),
        displayOrder: z.number().int().min(0).optional(),
      }),
    )
    .optional(),
});

export const adminCreateCouponSchema = z.object({
  code: z.string().trim().min(3).max(40),
  description: z.string().trim().max(200).optional(),
  discountType: z.enum(["PERCENTAGE", "FIXED_CENTS"]),
  discountValue: z.number().int().positive(),
  minOrderCents: z.number().int().min(0).optional(),
  maxDiscountCents: z.number().int().positive().nullable().optional(),
  maxUses: z.number().int().positive().nullable().optional(),
  maxUsesPerUser: z.number().int().min(1).max(100).optional(),
  startsAt: z.coerce.date().nullable().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const adminToggleSchema = z.object({
  isActive: z.boolean(),
});

export const adminUpdateOrderSchema = z.object({
  status: z.enum(["PREPARING", "SHIPPED", "DELIVERED", "CANCELLED"]),
  trackingCode: z.string().trim().max(80).nullable().optional(),
});

export const adminCreateBannerSchema = z.object({
  slot: z.enum(["HERO_PRIMARY", "SECONDARY_DROP", "ANNOUNCEMENT_BAR"]),
  title: z.string().trim().min(2).max(140),
  subtitle: z.string().trim().max(260).nullable().optional(),
  ctaLabel: z.string().trim().max(60).nullable().optional(),
  ctaUrl: z.string().trim().max(255).nullable().optional(),
  imageUrl: safeImageUrlSchema,
  imagePublicId: z.string().trim().min(1).max(255),
  mobileImageUrl: safeImageUrlSchema.nullable().optional(),
  isActive: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
});

export const adminSignUploadSchema = z.object({
  folder: z.enum(ALLOWED_UPLOAD_FOLDERS),
  publicId: z.string().trim().max(120).optional(),
});
