import {
  MAX_IMAGES_PER_COLOR,
  type AdminActor,
  type AdminBannerInput,
  type AdminBannerItem,
  type AdminCouponListItem,
  type AdminCreateCouponInput,
  type AdminCreateProductInput,
  type AdminDashboardMetrics,
  type AdminImageInput,
  type AdminOrderListItem,
  type AdminProductListItem,
  type AdminUpdateProductInput,
  type IAdminRepository,
} from "@core/application/ports/admin.ports";
import type { IAuditLogRepository } from "@core/application/ports/auth.ports";
import type { OrderStatusValue } from "@core/application/ports/checkout.ports";
import { EmailNotVerifiedError, ForbiddenError } from "@core/domain/errors/auth-errors";
import { DomainError } from "@core/domain/errors/domain-error";
import { Slug } from "@core/domain/value-objects/slug";

/**
 * Verificação RBAC obrigatória na camada Application (Defesa em Profundidade).
 * Exige estritamente role === "ADMIN" E emailVerified === true.
 * Desenvolvedor: Luis "BG"
 */
export function assertAdminActor(actor: AdminActor): void {
  if (!actor.emailVerified) {
    throw new EmailNotVerifiedError();
  }

  if (actor.role !== "ADMIN") {
    throw new ForbiddenError("Acesso restrito a administradores da Chatuba Store.");
  }
}

/**
 * Garante o limite máximo de 5 fotos por cor (ou gerais) no mesmo produto.
 */
export function assertMaxImagesPerColor(
  images: AdminImageInput[],
  maxPerColor = MAX_IMAGES_PER_COLOR,
): void {
  const counts = new Map<string, { label: string; count: number }>();

  for (const image of images) {
    const cleanColor = image.variantColor?.trim() || "";
    const key = cleanColor ? cleanColor.toLowerCase() : "__geral__";
    const label = cleanColor || "Gerais";
    const current = counts.get(key) ?? { label, count: 0 };
    current.count += 1;

    if (current.count > maxPerColor) {
      throw new DomainError(
        `Limite máximo de ${maxPerColor} fotos por cor excedido para "${current.label}".`,
        "MAX_IMAGES_PER_COLOR_EXCEEDED",
        400,
      );
    }

    counts.set(key, current);
  }
}

const ALLOWED_ADMIN_TRANSITIONS: Record<
  OrderStatusValue,
  Array<"PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED">
> = {
  PENDING_PAYMENT: ["CANCELLED"],
  PAID: ["PREPARING", "SHIPPED", "CANCELLED"],
  PREPARING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
  REFUNDED: [],
  EXPIRED: [],
};

/**
 * Casos de uso do Painel Administrativo com auditoria obrigatória em AuditLog.
 * Desenvolvedor: Luis "BG"
 */
export class AdminUseCases {
  constructor(
    private readonly adminRepo: IAdminRepository,
    private readonly auditLogRepo: IAuditLogRepository,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public async getDashboardMetrics(actor: AdminActor): Promise<AdminDashboardMetrics> {
    assertAdminActor(actor);
    return this.adminRepo.getDashboardMetrics();
  }

  // -------------------- PRODUTOS --------------------

  public async listProducts(actor: AdminActor): Promise<AdminProductListItem[]> {
    assertAdminActor(actor);
    return this.adminRepo.listProducts();
  }

  public async createProduct(
    actor: AdminActor,
    input: AdminCreateProductInput,
  ): Promise<{ id: string; slug: string }> {
    assertAdminActor(actor);

    if (input.basePriceCents <= 0) {
      throw new DomainError("Preço base deve ser maior que zero.", "INVALID_PRICE");
    }

    if (
      input.compareAtPriceCents !== undefined &&
      input.compareAtPriceCents !== null &&
      input.compareAtPriceCents <= input.basePriceCents
    ) {
      throw new DomainError(
        "O preço promocional ('de') deve ser maior que o preço atual de venda.",
        "INVALID_COMPARE_PRICE",
      );
    }

    if (input.variants.length === 0) {
      throw new DomainError(
        "Cadastre ao menos uma variante (tamanho/cor/estoque) para o produto.",
        "VARIANTS_REQUIRED",
      );
    }

    assertMaxImagesPerColor(input.images);

    const slug = input.slug ? Slug.create(input.slug).value : Slug.fromText(input.name).value;
    const created = await this.adminRepo.createProduct({ ...input, slug });

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: "ADMIN_PRODUCT_CREATED",
      entityType: "Product",
      entityId: created.id,
      metadata: { slug: created.slug, basePriceCents: input.basePriceCents },
      ipAddress: actor.ipAddress,
    });

    return created;
  }

  public async updateProduct(
    actor: AdminActor,
    productId: string,
    input: AdminUpdateProductInput,
  ): Promise<void> {
    assertAdminActor(actor);

    if (input.basePriceCents !== undefined && input.basePriceCents <= 0) {
      throw new DomainError("Preço base inválido.", "INVALID_PRICE");
    }

    if (
      input.basePriceCents !== undefined &&
      input.compareAtPriceCents !== undefined &&
      input.compareAtPriceCents !== null &&
      input.compareAtPriceCents <= input.basePriceCents
    ) {
      throw new DomainError(
        "O preço promocional ('de') deve ser maior que o preço atual de venda.",
        "INVALID_COMPARE_PRICE",
      );
    }

    if (input.images !== undefined) {
      assertMaxImagesPerColor(input.images);
    }

    const updated = await this.adminRepo.updateProduct(productId, input);
    if (!updated) {
      throw new DomainError("Produto não encontrado.", "PRODUCT_NOT_FOUND", 404);
    }

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: "ADMIN_PRODUCT_UPDATED",
      entityType: "Product",
      entityId: productId,
      metadata: {
        status: input.status,
        basePriceCents: input.basePriceCents,
        updatedVariantsCount: input.variantStockUpdates?.length ?? 0,
        newVariantsCount: input.newVariants?.length ?? 0,
        imagesCount: input.images?.length,
      },
      ipAddress: actor.ipAddress,
    });
  }

  public async deleteProduct(actor: AdminActor, productId: string): Promise<void> {
    assertAdminActor(actor);

    const deleted = await this.adminRepo.softDeleteProduct(productId, this.nowProvider());
    if (!deleted) {
      throw new DomainError("Produto não encontrado.", "PRODUCT_NOT_FOUND", 404);
    }

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: "ADMIN_PRODUCT_SOFT_DELETED",
      entityType: "Product",
      entityId: productId,
      ipAddress: actor.ipAddress,
    });
  }

  // -------------------- CUPONS --------------------

  public async listCoupons(actor: AdminActor): Promise<AdminCouponListItem[]> {
    assertAdminActor(actor);
    return this.adminRepo.listCoupons();
  }

  public async createCoupon(
    actor: AdminActor,
    input: AdminCreateCouponInput,
  ): Promise<AdminCouponListItem> {
    assertAdminActor(actor);

    const normalizedCode = input.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(normalizedCode)) {
      throw new DomainError(
        "Código do cupom deve ter entre 3 e 40 caracteres alfanuméricos.",
        "INVALID_COUPON_CODE",
      );
    }

    if (
      input.discountType === "PERCENTAGE" &&
      (input.discountValue < 1 || input.discountValue > 100)
    ) {
      throw new DomainError(
        "Desconto percentual deve ficar entre 1% e 100%.",
        "INVALID_COUPON_VALUE",
      );
    }

    if (input.discountType === "FIXED_CENTS" && input.discountValue <= 0) {
      throw new DomainError("Valor fixo de desconto deve ser maior que zero.", "INVALID_COUPON_VALUE");
    }

    if (
      input.startsAt &&
      input.expiresAt &&
      input.expiresAt.getTime() <= input.startsAt.getTime()
    ) {
      throw new DomainError(
        "A data de expiração do cupom deve ser posterior à data de início.",
        "INVALID_COUPON_DATES",
      );
    }

    const created = await this.adminRepo.createCoupon({
      ...input,
      code: normalizedCode,
    });

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: "ADMIN_COUPON_CREATED",
      entityType: "Coupon",
      entityId: created.id,
      metadata: { code: created.code, discountType: created.discountType },
      ipAddress: actor.ipAddress,
    });

    return created;
  }

  public async toggleCoupon(
    actor: AdminActor,
    couponId: string,
    isActive: boolean,
  ): Promise<void> {
    assertAdminActor(actor);

    const updated = await this.adminRepo.setCouponActive(couponId, isActive);
    if (!updated) {
      throw new DomainError("Cupom não encontrado.", "COUPON_NOT_FOUND", 404);
    }

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: isActive ? "ADMIN_COUPON_ACTIVATED" : "ADMIN_COUPON_DEACTIVATED",
      entityType: "Coupon",
      entityId: couponId,
      ipAddress: actor.ipAddress,
    });
  }

  // -------------------- PEDIDOS & RASTREIO --------------------

  public async listOrders(
    actor: AdminActor,
    statusFilter?: OrderStatusValue,
  ): Promise<AdminOrderListItem[]> {
    assertAdminActor(actor);
    return this.adminRepo.listOrders(statusFilter);
  }

  public async updateOrderFulfillment(
    actor: AdminActor,
    input: {
      orderId: string;
      status: "PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
      trackingCode?: string | null;
    },
  ): Promise<void> {
    assertAdminActor(actor);

    const currentStatus = await this.adminRepo.findOrderStatus(input.orderId);
    if (!currentStatus) {
      throw new DomainError("Pedido não encontrado.", "ORDER_NOT_FOUND", 404);
    }

    const allowedNext = ALLOWED_ADMIN_TRANSITIONS[currentStatus];
    if (!allowedNext.includes(input.status)) {
      throw new DomainError(
        `Transição de status inválida: ${currentStatus} -> ${input.status}.`,
        "INVALID_ORDER_STATUS_TRANSITION",
        409,
      );
    }

    const cleanTracking = input.trackingCode?.trim().toUpperCase() || null;
    if (input.status === "SHIPPED" && !cleanTracking) {
      throw new DomainError(
        "Informe o código de rastreio ao marcar o pedido como enviado.",
        "TRACKING_CODE_REQUIRED",
        400,
      );
    }

    await this.adminRepo.updateOrderFulfillment({
      orderId: input.orderId,
      status: input.status,
      trackingCode: cleanTracking,
      now: this.nowProvider(),
    });

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: "ADMIN_ORDER_STATUS_UPDATED",
      entityType: "Order",
      entityId: input.orderId,
      metadata: {
        fromStatus: currentStatus,
        toStatus: input.status,
        trackingCode: cleanTracking,
      },
      ipAddress: actor.ipAddress,
    });
  }

  // -------------------- VITRINE / BANNERS --------------------

  public async listBanners(actor: AdminActor): Promise<AdminBannerItem[]> {
    assertAdminActor(actor);
    return this.adminRepo.listBanners();
  }

  public async createBanner(actor: AdminActor, input: AdminBannerInput): Promise<AdminBannerItem> {
    assertAdminActor(actor);

    const created = await this.adminRepo.createBanner(input);

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: "ADMIN_BANNER_CREATED",
      entityType: "StorefrontBanner",
      entityId: created.id,
      metadata: { slot: created.slot, title: created.title },
      ipAddress: actor.ipAddress,
    });

    return created;
  }

  public async toggleBanner(
    actor: AdminActor,
    bannerId: string,
    isActive: boolean,
  ): Promise<void> {
    assertAdminActor(actor);

    const ok = await this.adminRepo.setBannerActive(bannerId, isActive);
    if (!ok) {
      throw new DomainError("Banner não encontrado.", "BANNER_NOT_FOUND", 404);
    }

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: isActive ? "ADMIN_BANNER_ACTIVATED" : "ADMIN_BANNER_DEACTIVATED",
      entityType: "StorefrontBanner",
      entityId: bannerId,
      ipAddress: actor.ipAddress,
    });
  }

  public async deleteBanner(actor: AdminActor, bannerId: string): Promise<void> {
    assertAdminActor(actor);

    const ok = await this.adminRepo.deleteBanner(bannerId);
    if (!ok) {
      throw new DomainError("Banner não encontrado.", "BANNER_NOT_FOUND", 404);
    }

    await this.auditLogRepo.log({
      actorId: actor.userId,
      action: "ADMIN_BANNER_DELETED",
      entityType: "StorefrontBanner",
      entityId: bannerId,
      ipAddress: actor.ipAddress,
    });
  }
}
