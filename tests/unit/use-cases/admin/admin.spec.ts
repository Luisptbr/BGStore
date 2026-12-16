import { describe, expect, it, vi } from "vitest";
import type { AdminActor, IAdminRepository } from "@core/application/ports/admin.ports";
import { AdminUseCases, assertAdminActor } from "@core/application/use-cases/admin/admin.use-cases";
import { EmailNotVerifiedError, ForbiddenError } from "@core/domain/errors/auth-errors";
import { DomainError } from "@core/domain/errors/domain-error";
import { InMemoryAuditLogRepository } from "@tests/fakes/auth.fakes";

const VERIFIED_ADMIN: AdminActor = {
  userId: "admin-1",
  role: "ADMIN",
  emailVerified: true,
  ipAddress: "10.0.0.1",
};

function createRepoMock(overrides: Partial<IAdminRepository> = {}): IAdminRepository {
  return {
    getDashboardMetrics: vi.fn(),
    listProducts: vi.fn(),
    createProduct: vi.fn(async (input) => ({ id: "prod-1", slug: input.slug })),
    updateProduct: vi.fn(async () => true),
    softDeleteProduct: vi.fn(async () => true),
    listCoupons: vi.fn(),
    createCoupon: vi.fn(async (input) => ({
      id: "cp-1",
      code: input.code,
      description: input.description ?? null,
      discountType: input.discountType,
      discountValue: input.discountValue,
      minOrderCents: input.minOrderCents ?? 0,
      maxDiscountCents: input.maxDiscountCents ?? null,
      maxUses: input.maxUses ?? null,
      maxUsesPerUser: input.maxUsesPerUser ?? 1,
      currentUses: 0,
      startsAt: input.startsAt ?? null,
      expiresAt: input.expiresAt ?? null,
      isActive: true,
      createdAt: new Date(),
    })),
    setCouponActive: vi.fn(async () => true),
    listOrders: vi.fn(),
    findOrderStatus: vi.fn(async () => "PAID" as const),
    updateOrderFulfillment: vi.fn(async () => true),
    listBanners: vi.fn(),
    createBanner: vi.fn(),
    setBannerActive: vi.fn(async () => true),
    deleteBanner: vi.fn(async () => true),
    ...overrides,
  };
}

describe("Painel Administrativo — RBAC, Validações e AuditLog", () => {
  it("deve bloquear CUSTOMER e ADMIN sem e-mail verificado", () => {
    expect(() =>
      assertAdminActor({ userId: "c1", role: "CUSTOMER", emailVerified: true }),
    ).toThrow(ForbiddenError);

    expect(() =>
      assertAdminActor({ userId: "a1", role: "ADMIN", emailVerified: false }),
    ).toThrow(EmailNotVerifiedError);

    expect(() => assertAdminActor(VERIFIED_ADMIN)).not.toThrow();
  });

  it("deve gerar slug, validar preço promocional e gravar AuditLog ao criar produto", async () => {
    const repo = createRepoMock();
    const audit = new InMemoryAuditLogRepository();
    const admin = new AdminUseCases(repo, audit);

    // Preço promocional menor que preço base deve falhar
    await expect(
      admin.createProduct(VERIFIED_ADMIN, {
        name: "Oversized Cyber Oni",
        description: "Algodão 240g com estampa DTG",
        basePriceCents: 20000,
        compareAtPriceCents: 18000,
        variants: [
          {
            sku: "CHB-ONI-G",
            size: "G",
            colorName: "Preto",
            colorHex: "#111111",
            stockQuantity: 10,
          },
        ],
        images: [],
      }),
    ).rejects.toThrow(DomainError);

    const created = await admin.createProduct(VERIFIED_ADMIN, {
      name: "Camiseta Oversized — Dragão Néon!",
      description: "Algodão 240g com estampa DTG",
      basePriceCents: 19990,
      compareAtPriceCents: 24990,
      variants: [
        {
          sku: "CHB-DRG-G",
          size: "G",
          colorName: "Preto",
          colorHex: "#111111",
          stockQuantity: 10,
        },
      ],
      images: [],
    });

    expect(created.slug).toBe("camiseta-oversized-dragao-neon");
    expect(audit.entries.some((e) => e.action === "ADMIN_PRODUCT_CREATED")).toBe(true);
  });

  it("deve validar máquina de estados de envio e exigir código de rastreio ao enviar", async () => {
    const audit = new InMemoryAuditLogRepository();

    // Pedido ainda PENDING_PAYMENT não pode ir direto para SHIPPED
    const pendingRepo = createRepoMock({
      findOrderStatus: vi.fn(async () => "PENDING_PAYMENT" as const),
    });
    const adminPending = new AdminUseCases(pendingRepo, audit);

    await expect(
      adminPending.updateOrderFulfillment(VERIFIED_ADMIN, {
        orderId: "ord-1",
        status: "SHIPPED",
        trackingCode: "BR123456789BR",
      }),
    ).rejects.toThrow(DomainError);

    // Pedido PAID exige código de rastreio ao marcar como SHIPPED
    const paidRepo = createRepoMock({
      findOrderStatus: vi.fn(async () => "PAID" as const),
    });
    const adminPaid = new AdminUseCases(paidRepo, audit);

    await expect(
      adminPaid.updateOrderFulfillment(VERIFIED_ADMIN, {
        orderId: "ord-2",
        status: "SHIPPED",
        trackingCode: "",
      }),
    ).rejects.toThrow(DomainError);

    await adminPaid.updateOrderFulfillment(VERIFIED_ADMIN, {
      orderId: "ord-2",
      status: "SHIPPED",
      trackingCode: "br998877665br",
    });

    expect(paidRepo.updateOrderFulfillment).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: "ord-2",
        status: "SHIPPED",
        trackingCode: "BR998877665BR",
      }),
    );
    expect(audit.entries.some((e) => e.action === "ADMIN_ORDER_STATUS_UPDATED")).toBe(true);
  });
});
