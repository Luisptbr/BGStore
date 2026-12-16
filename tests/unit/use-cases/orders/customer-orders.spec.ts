import { describe, expect, it, vi } from "vitest";
import {
  getOrderStatusPresentation,
  ListCustomerOrdersUseCase,
  type ICustomerOrderReadRepository,
} from "@core/application/use-cases/orders/customer-orders.use-cases";
import { UnauthorizedError } from "@core/domain/errors/auth-errors";

describe("Área do Cliente — ListCustomerOrdersUseCase e Status", () => {
  it("deve exigir userId autenticado e consultar estritamente pedidos daquele usuário", async () => {
    const listMock = vi.fn().mockResolvedValue([]);
    const repo: ICustomerOrderReadRepository = { listByUserId: listMock };
    const useCase = new ListCustomerOrdersUseCase(repo);

    await expect(useCase.execute("   ")).rejects.toThrow(UnauthorizedError);

    await useCase.execute("user-123");
    expect(listMock).toHaveBeenCalledWith("user-123");
  });

  it("deve mapear corretamente cada status de pedido para etapa da linha do tempo em PT-BR", () => {
    expect(getOrderStatusPresentation("PENDING_PAYMENT")).toMatchObject({
      stepIndex: 0,
      tone: "warning",
    });
    expect(getOrderStatusPresentation("PAID").stepIndex).toBe(1);
    expect(getOrderStatusPresentation("PREPARING").stepIndex).toBe(2);
    expect(getOrderStatusPresentation("SHIPPED").stepIndex).toBe(3);
    expect(getOrderStatusPresentation("DELIVERED").stepIndex).toBe(4);
    expect(getOrderStatusPresentation("CANCELLED")).toMatchObject({
      stepIndex: -1,
      tone: "danger",
    });
    expect(getOrderStatusPresentation("EXPIRED").stepIndex).toBe(-1);
  });
});
