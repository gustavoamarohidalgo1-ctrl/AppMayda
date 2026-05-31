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

export type OrderClaimCompensation = {
  amount: number;
  couponCode?: string;
  note?: string;
  type: 'coupon' | 'none' | 'refund_review' | 'replacement';
};

export type OrderClaimContactEvent = {
  actorEmail?: string;
  channel: 'call' | 'in_person' | 'system' | 'whatsapp';
  contactedAt: string;
  note: string;
};

export type ReturnRefundWorkflowStatus =
  | 'approved'
  | 'closed'
  | 'refunded'
  | 'rejected'
  | 'requested'
  | 'stock_adjusted';

export type ReturnRefundWorkflowAction =
  | 'approve'
  | 'close'
  | 'mark_refunded'
  | 'mark_stock_adjusted'
  | 'reject';

export type ReturnRefundWorkflow = {
  approvalReason?: string;
  approvedAt?: string;
  approvedBy?: string;
  closedAt?: string;
  closedBy?: string;
  evidenceUri?: string;
  note?: string;
  refundAmount?: number;
  refundedAt?: string;
  refundedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  requestedAt: string;
  status: ReturnRefundWorkflowStatus;
  stockAdjustedAt?: string;
  stockAdjustedBy?: string;
};

export type OrderClaim = {
  assignedTo?: string;
  compensation?: OrderClaimCompensation;
  contactHistory?: OrderClaimContactEvent[];
  createdAt: string;
  createdBy?: string;
  customerName: string;
  customerPhone: string;
  dueAt?: string;
  id: string;
  impact: OrderClaimImpact;
  note?: string;
  orderId: string;
  photoUri?: string;
  reason: OrderClaimReason;
  resolvedAt?: string;
  returnRefundWorkflow?: ReturnRefundWorkflow;
  status: OrderClaimStatus;
  total: number;
  updatedAt: string;
};

export type CreateOrderClaimInput = {
  assignedTo?: string;
  compensation?: OrderClaimCompensation;
  contactHistory?: OrderClaimContactEvent[];
  dueAt?: string;
  createdBy?: string;
  id?: string;
  note?: string;
  orderId: string;
  photoUri?: string;
  reason: OrderClaimReason;
  returnRefundWorkflow?: ReturnRefundWorkflow;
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

export const getReturnRefundWorkflowStatusLabel = (status: ReturnRefundWorkflowStatus) => {
  const labels: Record<ReturnRefundWorkflowStatus, string> = {
    approved: 'Aprobado',
    closed: 'Cerrado',
    refunded: 'Reembolsado',
    rejected: 'Rechazado',
    requested: 'Solicitado',
    stock_adjusted: 'Stock ajustado',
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

export const getOrderClaimSlaHours = (reason: OrderClaimReason) => {
  const slaByReason: Record<OrderClaimReason, number> = {
    damaged_product: 24,
    delayed_delivery: 8,
    missing_item: 12,
    other: 48,
    payment_issue: 8,
    wrong_product: 12,
  };

  return slaByReason[reason];
};

export const suggestOrderClaimCompensation = (
  claim: Pick<OrderClaim, 'reason' | 'total'>,
): OrderClaimCompensation => {
  const cappedTotal = Math.max(0, claim.total);

  if (claim.reason === 'payment_issue') {
    return {
      amount: 0,
      note: 'Revisar devolucion o regularizacion de pago antes de compensar.',
      type: 'refund_review',
    };
  }

  if (claim.reason === 'wrong_product' || claim.reason === 'missing_item' || claim.reason === 'damaged_product') {
    return {
      amount: Math.min(15, Math.round(cappedTotal * 0.15 * 100) / 100),
      note: 'Sugerir reposicion o cupon si el cliente acepta.',
      type: 'replacement',
    };
  }

  if (claim.reason === 'delayed_delivery') {
    return {
      amount: Math.min(8, Math.round(cappedTotal * 0.1 * 100) / 100),
      note: 'Cupon de disculpa por demora.',
      type: 'coupon',
    };
  }

  return {
    amount: 0,
    type: 'none',
  };
};

const shouldOpenReturnRefundWorkflow = (
  compensation: OrderClaimCompensation,
  impact: OrderClaimImpact,
) => compensation.type !== 'none' || impact.cash !== 'none' || impact.stock !== 'none';

export const createInitialReturnRefundWorkflow = ({
  compensation,
  impact,
  now,
  photoUri,
  status,
}: {
  compensation: OrderClaimCompensation;
  impact: OrderClaimImpact;
  now: Date;
  photoUri?: string;
  status: OrderClaimStatus;
}): ReturnRefundWorkflow | undefined => {
  if (!shouldOpenReturnRefundWorkflow(compensation, impact)) {
    return undefined;
  }

  const timestamp = now.toISOString();

  return {
    evidenceUri: photoUri,
    note: compensation.note,
    refundAmount: compensation.type === 'refund_review' ? compensation.amount : undefined,
    requestedAt: timestamp,
    status: status === 'rejected' ? 'rejected' : status === 'resolved' ? 'closed' : 'requested',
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
  const impact = deriveOrderClaimImpact(input.reason);
  const compensation = input.compensation ?? suggestOrderClaimCompensation({ reason: input.reason, total: order.total });
  const dueAt =
    input.dueAt?.trim() ||
    new Date(now.getTime() + getOrderClaimSlaHours(input.reason) * 60 * 60 * 1000).toISOString();

  return {
    assignedTo: input.assignedTo?.trim() || undefined,
    compensation,
    contactHistory: input.contactHistory,
    createdAt: timestamp,
    createdBy: input.createdBy?.trim() || undefined,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    dueAt,
    id: input.id ?? `claim-${order.id}-${Date.parse(timestamp) || Date.now()}`,
    impact,
    note: input.note?.trim() || undefined,
    orderId: input.orderId,
    photoUri: input.photoUri?.trim() || undefined,
    reason: input.reason,
    resolvedAt: status === 'resolved' ? timestamp : undefined,
    returnRefundWorkflow: input.returnRefundWorkflow ?? createInitialReturnRefundWorkflow({
      compensation,
      impact,
      now,
      photoUri: input.photoUri?.trim() || undefined,
      status,
    }),
    status,
    total: order.total,
    updatedAt: timestamp,
  };
};

export const applyReturnRefundWorkflowAction = ({
  action,
  actorEmail,
  claim,
  evidenceUri,
  note,
  now = new Date(),
  refundAmount,
}: {
  action: ReturnRefundWorkflowAction;
  actorEmail?: string;
  claim: OrderClaim;
  evidenceUri?: string;
  note?: string;
  now?: Date;
  refundAmount?: number;
}): OrderClaim => {
  const timestamp = now.toISOString();
  const actor = actorEmail?.trim() || 'admin-local';
  const workflow = claim.returnRefundWorkflow ?? {
    evidenceUri: claim.photoUri,
    requestedAt: claim.createdAt,
    status: 'requested',
  };
  const nextWorkflow: ReturnRefundWorkflow = {
    ...workflow,
    evidenceUri: evidenceUri?.trim() || workflow.evidenceUri,
    note: note?.trim() || workflow.note,
  };
  let nextStatus = claim.status;
  let resolvedAt = claim.resolvedAt;

  if (action === 'approve') {
    nextWorkflow.approvalReason = note?.trim() || nextWorkflow.approvalReason;
    nextWorkflow.approvedAt = timestamp;
    nextWorkflow.approvedBy = actor;
    nextWorkflow.status = 'approved';
    nextStatus = 'in_review';
    resolvedAt = undefined;
  } else if (action === 'reject') {
    nextWorkflow.rejectedAt = timestamp;
    nextWorkflow.rejectedBy = actor;
    nextWorkflow.rejectionReason = note?.trim() || nextWorkflow.rejectionReason;
    nextWorkflow.status = 'rejected';
    nextStatus = 'rejected';
    resolvedAt = timestamp;
  } else if (action === 'mark_stock_adjusted') {
    nextWorkflow.stockAdjustedAt = timestamp;
    nextWorkflow.stockAdjustedBy = actor;
    nextWorkflow.status = 'stock_adjusted';
    nextStatus = 'in_review';
    resolvedAt = undefined;
  } else if (action === 'mark_refunded') {
    nextWorkflow.refundAmount = Math.max(0, refundAmount ?? nextWorkflow.refundAmount ?? claim.compensation?.amount ?? 0);
    nextWorkflow.refundedAt = timestamp;
    nextWorkflow.refundedBy = actor;
    nextWorkflow.status = 'refunded';
    nextStatus = 'resolved';
    resolvedAt = timestamp;
  } else {
    nextWorkflow.closedAt = timestamp;
    nextWorkflow.closedBy = actor;
    nextWorkflow.status = 'closed';
    nextStatus = 'resolved';
    resolvedAt = timestamp;
  }

  return {
    ...claim,
    resolvedAt,
    returnRefundWorkflow: nextWorkflow,
    status: nextStatus,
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
