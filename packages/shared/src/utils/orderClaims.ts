import type { AdminOrder } from '../services/adminOrderService';

export type OrderClaimReason =
  | 'wrong_product'
  | 'missing_item'
  | 'damaged_product'
  | 'delayed_delivery'
  | 'payment_issue'
  | 'other';

export type OrderClaimStatus = 'open' | 'in_review' | 'resolved' | 'rejected';

export type OrderClaimImpactAction =
  | 'cash_review'
  | 'customer_follow_up'
  | 'none'
  | 'payment_reconciliation'
  | 'stock_review';

export type OrderClaimImpact = {
  cash: OrderClaimImpactAction;
  customer: OrderClaimImpactAction;
  stock: OrderClaimImpactAction;
  summary: string;
};

export type OrderClaim = {
  createdAt: string;
  createdBy?: string;
  customerName: string;
  customerPhone: string;
  id: string;
  impact: OrderClaimImpact;
  note?: string;
  orderId: string;
  photoUri?: string;
  reason: OrderClaimReason;
  resolvedAt?: string;
  status: OrderClaimStatus;
  total: number;
  updatedAt: string;
};

export type CreateOrderClaimInput = {
  createdBy?: string;
  id?: string;
  note?: string;
  orderId: string;
  photoUri?: string;
  reason: OrderClaimReason;
  status?: OrderClaimStatus;
};

export type OrderClaimSummary = {
  byReason: Record<OrderClaimReason, number>;
  byStatus: Record<OrderClaimStatus, number>;
  cashImpactCount: number;
  customerImpactCount: number;
  openCount: number;
  stockImpactCount: number;
  totalCount: number;
};

export const orderClaimReasonOptions: OrderClaimReason[] = [
  'wrong_product',
  'missing_item',
  'damaged_product',
  'delayed_delivery',
  'payment_issue',
  'other',
];

export const orderClaimStatusOptions: OrderClaimStatus[] = ['open', 'in_review', 'resolved', 'rejected'];

const emptyReasonCounts = (): Record<OrderClaimReason, number> => ({
  damaged_product: 0,
  delayed_delivery: 0,
  missing_item: 0,
  other: 0,
  payment_issue: 0,
  wrong_product: 0,
});

const emptyStatusCounts = (): Record<OrderClaimStatus, number> => ({
  in_review: 0,
  open: 0,
  rejected: 0,
  resolved: 0,
});

export const getOrderClaimReasonLabel = (reason: OrderClaimReason) => {
  const labels: Record<OrderClaimReason, string> = {
    damaged_product: 'Producto danado',
    delayed_delivery: 'Demora',
    missing_item: 'Incompleto',
    other: 'Otro',
    payment_issue: 'Pago',
    wrong_product: 'Producto incorrecto',
  };

  return labels[reason];
};

export const getOrderClaimStatusLabel = (status: OrderClaimStatus) => {
  const labels: Record<OrderClaimStatus, string> = {
    in_review: 'En revision',
    open: 'Abierto',
    rejected: 'Rechazado',
    resolved: 'Resuelto',
  };

  return labels[status];
};

export const deriveOrderClaimImpact = (reason: OrderClaimReason): OrderClaimImpact => {
  if (reason === 'payment_issue') {
    return {
      cash: 'payment_reconciliation',
      customer: 'customer_follow_up',
      stock: 'none',
      summary: 'Caja: conciliar pago. Cliente: seguimiento obligatorio.',
    };
  }

  if (reason === 'delayed_delivery') {
    return {
      cash: 'cash_review',
      customer: 'customer_follow_up',
      stock: 'none',
      summary: 'Caja: revisar descuento o compensacion. Cliente: seguimiento obligatorio.',
    };
  }

  if (reason === 'wrong_product' || reason === 'missing_item' || reason === 'damaged_product') {
    return {
      cash: 'cash_review',
      customer: 'customer_follow_up',
      stock: 'stock_review',
      summary: 'Caja: revisar devolucion. Stock: revisar reposicion o merma. Cliente: seguimiento obligatorio.',
    };
  }

  return {
    cash: 'none',
    customer: 'customer_follow_up',
    stock: 'none',
    summary: 'Cliente: seguimiento obligatorio.',
  };
};

export const createOrderClaim = ({
  input,
  now = new Date(),
  order,
}: {
  input: CreateOrderClaimInput;
  now?: Date;
  order: AdminOrder;
}): OrderClaim => {
  const timestamp = now.toISOString();
  const status = input.status ?? 'open';

  return {
    createdAt: timestamp,
    createdBy: input.createdBy?.trim() || undefined,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    id: input.id ?? `claim-${order.id}-${Date.parse(timestamp) || Date.now()}`,
    impact: deriveOrderClaimImpact(input.reason),
    note: input.note?.trim() || undefined,
    orderId: input.orderId,
    photoUri: input.photoUri?.trim() || undefined,
    reason: input.reason,
    resolvedAt: status === 'resolved' ? timestamp : undefined,
    status,
    total: order.total,
    updatedAt: timestamp,
  };
};

export const updateOrderClaimStatus = ({
  claim,
  now = new Date(),
  status,
}: {
  claim: OrderClaim;
  now?: Date;
  status: OrderClaimStatus;
}): OrderClaim => {
  const timestamp = now.toISOString();

  return {
    ...claim,
    resolvedAt: status === 'resolved' ? claim.resolvedAt ?? timestamp : undefined,
    status,
    updatedAt: timestamp,
  };
};

export const groupOrderClaimsByOrderId = (claims: OrderClaim[]) =>
  claims.reduce<Record<string, OrderClaim[]>>((groups, claim) => {
    groups[claim.orderId] = [...(groups[claim.orderId] ?? []), claim];
    return groups;
  }, {});

export const buildOrderClaimSummary = (claims: OrderClaim[]): OrderClaimSummary => {
  const byReason = emptyReasonCounts();
  const byStatus = emptyStatusCounts();

  claims.forEach((claim) => {
    byReason[claim.reason] += 1;
    byStatus[claim.status] += 1;
  });

  return {
    byReason,
    byStatus,
    cashImpactCount: claims.filter((claim) => claim.impact.cash !== 'none').length,
    customerImpactCount: claims.filter((claim) => claim.impact.customer !== 'none').length,
    openCount: claims.filter((claim) => claim.status === 'open' || claim.status === 'in_review').length,
    stockImpactCount: claims.filter((claim) => claim.impact.stock !== 'none').length,
    totalCount: claims.length,
  };
};
