import type { ClothingSizeValue } from "@core/application/ports/catalog.ports";

/**
 * Contratos de domínio/aplicação para Checkout, Pedidos, Endereços, Pagamentos e Webhooks.
 * Desenvolvedor: Luis "BG"
 */

export type PaymentMethodValue = "PIX" | "CREDIT_CARD" | "BOLETO";

export type OrderStatusValue =
  | "PENDING_PAYMENT"
  | "PAID"
  | "PREPARING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED"
  | "EXPIRED";

export type PaymentStatusValue =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "REFUNDED"
  | "CHARGEBACK";

export interface AddressRecord {
  id: string;
  userId: string;
  label: string;
  recipient: string;
  zipCode: string;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  isDefault: boolean;
}

export interface CreateAddressInput {
  label: string;
  recipient: string;
  zipCode: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  isDefault?: boolean;
}

export interface IAddressRepository {
  listByUser(userId: string): Promise<AddressRecord[]>;
  findByIdForUser(addressId: string, userId: string): Promise<AddressRecord | null>;
  createForUser(userId: string, input: CreateAddressInput): Promise<AddressRecord>;
  deleteForUser(addressId: string, userId: string): Promise<boolean>;
}

export interface OrderItemSnapshotInput {
  productId: string;
  variantId: string;
  productNameSnapshot: string;
  variantSkuSnapshot: string;
  sizeSnapshot: ClothingSizeValue;
  colorSnapshot: string;
  imageUrlSnapshot: string | null;
  unitPriceCents: number;
  quantity: number;
  totalPriceCents: number;
}

export interface CreateAtomicOrderInput {
  orderNumber: string;
  userId: string;
  paymentMethod: PaymentMethodValue;
  paymentProvider: string;
  idempotencyKey: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  couponId: string | null;
  couponCodeSnapshot: string | null;
  shippingCarrier: string;
  shippingService: string;
  shippingEstimatedDays: number;
  shippingAddressSnapshot: Omit<AddressRecord, "id" | "userId" | "isDefault">;
  paymentExpiresAt: Date;
  items: OrderItemSnapshotInput[];
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  status: OrderStatusValue;
  paymentStatus: PaymentStatusValue;
  paymentMethod: PaymentMethodValue;
  paymentProvider: string;
  externalPaymentId: string | null;
  idempotencyKey: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  couponId: string | null;
  couponCodeSnapshot: string | null;
  shippingCarrier: string;
  shippingService: string;
  shippingEstimatedDays: number;
  trackingCode: string | null;
  paymentExpiresAt: Date | null;
  paidAt: Date | null;
  createdAt: Date;
}

export interface IOrderRepository {
  findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<OrderRecord | null>;
  findById(orderId: string): Promise<OrderRecord | null>;
  findByExternalPaymentId(externalPaymentId: string): Promise<OrderRecord | null>;
  createOrderWithAtomicReservation(input: CreateAtomicOrderInput): Promise<OrderRecord>;
  attachExternalPayment(orderId: string, externalPaymentId: string): Promise<void>;
  confirmOrderPaid(orderId: string, externalPaymentId: string, paidAt: Date): Promise<boolean>;
  cancelPendingOrderAndReleaseStock(
    orderId: string,
    nextStatus: "CANCELLED" | "EXPIRED",
    nextPaymentStatus: "REJECTED" | "CANCELLED",
    cancelledAt: Date,
  ): Promise<boolean>;
  markOrderRefundedOrChargeback(
    orderId: string,
    nextStatus: "REFUNDED",
    nextPaymentStatus: "REFUNDED" | "CHARGEBACK",
  ): Promise<void>;
  findExpiredPendingOrderIds(now: Date, limit?: number): Promise<string[]>;
}

export interface CreateGatewayPaymentInput {
  orderId: string;
  orderNumber: string;
  idempotencyKey: string;
  amountCents: number;
  paymentMethod: PaymentMethodValue;
  payerEmail: string;
  payerName: string;
  cardToken?: string;
  installments?: number;
  expiresAt: Date;
}

export interface GatewayPaymentCreationResult {
  externalPaymentId: string;
  provider: string;
  status: PaymentStatusValue;
  pixQrCode?: string;
  pixQrCodeBase64?: string;
  boletoUrl?: string;
  boletoBarcode?: string;
}

export interface GatewayPaymentDetails {
  externalPaymentId: string;
  externalReference: string | null;
  status: PaymentStatusValue;
  amountCents: number;
}

export interface IPaymentGateway {
  readonly providerName: string;
  createPayment(input: CreateGatewayPaymentInput): Promise<GatewayPaymentCreationResult>;
  fetchPaymentDetails(externalPaymentId: string): Promise<GatewayPaymentDetails>;
}

export interface IWebhookEventRepository {
  tryBeginProcessing(input: {
    provider: string;
    externalEventId: string;
    eventType: string;
    payloadHash: string;
  }): Promise<"STARTED" | "ALREADY_PROCESSED">;
  markProcessed(externalEventId: string, processedAt: Date): Promise<void>;
  markFailed(externalEventId: string, errorMessage: string): Promise<void>;
}
