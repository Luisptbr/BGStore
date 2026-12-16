import type {
  OrderStatusValue,
  PaymentMethodValue,
  PaymentStatusValue,
} from "@core/application/ports/checkout.ports";
import { UnauthorizedError } from "@core/domain/errors/auth-errors";

/**
 * Leitura de pedidos do cliente autenticado (estritamente isolada por userId — anti-IDOR).
 * Desenvolvedor: Luis "BG"
 */

export interface CustomerOrderItemView {
  id: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  imageUrl: string | null;
  unitPriceCents: number;
  quantity: number;
  totalPriceCents: number;
}

export interface CustomerOrderView {
  id: string;
  orderNumber: string;
  status: OrderStatusValue;
  paymentStatus: PaymentStatusValue;
  paymentMethod: PaymentMethodValue;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  couponCode: string | null;
  shippingCarrier: string;
  shippingService: string;
  shippingEstimatedDays: number;
  trackingCode: string | null;
  paidAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  createdAt: Date;
  items: CustomerOrderItemView[];
}

export interface ICustomerOrderReadRepository {
  listByUserId(userId: string): Promise<CustomerOrderView[]>;
}

export interface OrderStatusPresentation {
  label: string;
  stepIndex: number; // 0..4 na linha do tempo (-1 para cancelado/estornado/expirado)
  tone: "neutral" | "success" | "warning" | "danger";
}

export function getOrderStatusPresentation(status: OrderStatusValue): OrderStatusPresentation {
  switch (status) {
    case "PENDING_PAYMENT":
      return { label: "Aguardando pagamento", stepIndex: 0, tone: "warning" };
    case "PAID":
      return { label: "Pagamento aprovado", stepIndex: 1, tone: "success" };
    case "PREPARING":
      return { label: "Separando drop", stepIndex: 2, tone: "neutral" };
    case "SHIPPED":
      return { label: "Enviado / Em trânsito", stepIndex: 3, tone: "success" };
    case "DELIVERED":
      return { label: "Entregue", stepIndex: 4, tone: "success" };
    case "CANCELLED":
      return { label: "Cancelado", stepIndex: -1, tone: "danger" };
    case "REFUNDED":
      return { label: "Reembolsado", stepIndex: -1, tone: "danger" };
    case "EXPIRED":
      return { label: "Pagamento expirado", stepIndex: -1, tone: "danger" };
  }
}

export class ListCustomerOrdersUseCase {
  constructor(private readonly orderReadRepo: ICustomerOrderReadRepository) {}

  public async execute(userId: string): Promise<CustomerOrderView[]> {
    if (!userId.trim()) {
      throw new UnauthorizedError();
    }

    return this.orderReadRepo.listByUserId(userId);
  }
}
