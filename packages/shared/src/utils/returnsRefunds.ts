import type { AdminOrder } from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import {
  getOrderClaimReasonLabel,
  getOrderClaimStatusLabel,
  getReturnRefundWorkflowStatusLabel,
  suggestOrderClaimCompensation,
  type OrderClaim,
  type OrderClaimReason,
  type OrderClaimStatus,
  type ReturnRefundWorkflowStatus,
} from './orderClaims';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type ReturnRefundResolutionType = 'coupon' | 'none' | 'refund' | 'replacement' | 'review';
export type ReturnRefundRisk = 'high' | 'low' | 'medium';

export type ReturnRefundLine = {
  approvalRequired: boolean;
  approvedBy?: string;
  auditCount: number;
  cashLinked: boolean;
  claimId: string;
  customerName: string;
  customerPhone: string;
  evidenceStatus: 'complete' | 'missing' | 'partial';
  nextAction: string;
  orderId: string;
  paymentAction: string;
  paymentProofStatus: 'missing' | 'observed' | 'present' | 'not_required';
  reason: OrderClaimReason;
  reasonLabel: string;
  refundAmount: number;
  resolutionType: ReturnRefundResolutionType;
  risk: ReturnRefundRisk;
  status: OrderClaimStatus;
  statusLabel: string;
  stockAction: string;
  workflowStatus?: ReturnRefundWorkflowStatus;
  workflowStatusLabel?: string;
};

export type ReturnsRefundsReport = {
  generatedAt: string;
  lines: ReturnRefundLine[];
  summary: {
    approvalRequiredCount: number;
    cashLinkedCount: number;
    couponCount: number;
    missingEvidenceCount: number;
    openCount: number;
    refundExposure: number;
    refundReviewCount: number;
    replacementCount: number;
    stockActionCount: number;
    totalCases: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const cashLinkedToOrder = (closure: CashClosure, orderId: string) =>
  closure.snapshot?.orders.some((order) => order.id === orderId) ?? false;

const getAuditEventsForClaim = (auditEvents: AuditEvent[], claim: OrderClaim) =>
  auditEvents.filter((event) =>
    event.entityId === claim.orderId ||
    event.entityId === claim.id ||
    event.detail.includes(claim.id) ||
    event.detail.includes(claim.orderId),
  );

const getApprovalActor = (events: AuditEvent[]) =>
  events.find((event) => /aprobad|approved|approval/i.test(`${event.action} ${event.detail}`))?.actorEmail;

const getResolutionType = (claim: OrderClaim): ReturnRefundResolutionType => {
  const compensation = claim.compensation ?? suggestOrderClaimCompensation(claim);

  if (claim.status === 'rejected') {
    return 'none';
  }

  if (compensation.type === 'refund_review') {
    return 'refund';
  }

  if (compensation.type === 'replacement') {
    return 'replacement';
  }

  if (compensation.type === 'coupon') {
    return 'coupon';
  }

  return claim.status === 'resolved' ? 'none' : 'review';
};

const getRefundAmount = (claim: OrderClaim, resolutionType: ReturnRefundResolutionType) => {
  const compensation = claim.compensation ?? suggestOrderClaimCompensation(claim);

  if (claim.returnRefundWorkflow?.refundAmount !== undefined) {
    return roundMoney(claim.returnRefundWorkflow.refundAmount);
  }

  if (resolutionType === 'refund') {
    return roundMoney(Math.max(compensation.amount, claim.reason === 'payment_issue' ? claim.total : 0));
  }

  return roundMoney(compensation.amount);
};

const getStockAction = (claim: OrderClaim, stockMovements: StockMovement[]) => {
  if (!['wrong_product', 'missing_item', 'damaged_product'].includes(claim.reason)) {
    return 'Sin movimiento de stock requerido.';
  }

  const hasStockMovement = stockMovements.some((movement) =>
    movement.reason.includes(claim.orderId) ||
    movement.id.includes(claim.orderId),
  );

  return hasStockMovement
    ? 'Stock ya tiene movimiento asociado; validar cierre.'
    : 'Registrar reposicion, merma o cambio antes de cerrar.';
};

const getPaymentProofStatus = (
  order: AdminOrder | undefined,
  report: PaymentReconciliationReport,
): ReturnRefundLine['paymentProofStatus'] => {
  if (!order || !['Yape', 'Plin'].includes(order.paymentMethod)) {
    return 'not_required';
  }

  const issue = report.issues.find((line) => line.orderId === order.id);

  if (issue) {
    return 'observed';
  }

  return order.paymentProofImageUrl || order.paymentOperationNumber ? 'present' : 'missing';
};

const getPaymentAction = (
  order: AdminOrder | undefined,
  resolutionType: ReturnRefundResolutionType,
  proofStatus: ReturnRefundLine['paymentProofStatus'],
) => {
  if (resolutionType === 'refund') {
    return 'Conciliar pago original y preparar reembolso aprobado.';
  }

  if (proofStatus === 'observed') {
    return 'Resolver comprobante observado antes de compensar.';
  }

  if (proofStatus === 'missing') {
    return 'Solicitar comprobante u operacion antes de cerrar.';
  }

  if (order?.paymentStatus === 'rejected') {
    return 'Regularizar pago rechazado antes de entregar compensacion.';
  }

  return 'Pago sin bloqueo directo para esta devolucion.';
};

const getEvidenceStatus = (claim: OrderClaim, proofStatus: ReturnRefundLine['paymentProofStatus']): ReturnRefundLine['evidenceStatus'] => {
  const hasClaimEvidence = Boolean(claim.photoUri || claim.returnRefundWorkflow?.evidenceUri);

  if (hasClaimEvidence && proofStatus !== 'missing') {
    return 'complete';
  }

  if (hasClaimEvidence || proofStatus === 'present' || proofStatus === 'not_required') {
    return 'partial';
  }

  return 'missing';
};

const getRisk = ({
  approvalRequired,
  evidenceStatus,
  refundAmount,
  status,
}: {
  approvalRequired: boolean;
  evidenceStatus: ReturnRefundLine['evidenceStatus'];
  refundAmount: number;
  status: OrderClaimStatus;
}): ReturnRefundRisk => {
  if (approvalRequired || evidenceStatus === 'missing' || refundAmount >= 30) {
    return 'high';
  }

  if (status === 'open' || status === 'in_review' || refundAmount > 0) {
    return 'medium';
  }

  return 'low';
};

const getNextAction = ({
  approvalRequired,
  evidenceStatus,
  resolutionType,
  status,
  workflowStatus,
}: {
  approvalRequired: boolean;
  evidenceStatus: ReturnRefundLine['evidenceStatus'];
  resolutionType: ReturnRefundResolutionType;
  status: OrderClaimStatus;
  workflowStatus?: ReturnRefundWorkflowStatus;
}) => {
  if (workflowStatus === 'rejected' || workflowStatus === 'closed' || workflowStatus === 'refunded') {
    return 'Auditar resultado, caja, stock y respuesta del cliente.';
  }

  if (workflowStatus === 'stock_adjusted') {
    return resolutionType === 'refund'
      ? 'Completar reembolso o emitir cupon segun aprobacion.'
      : 'Cerrar caso con evidencia de cambio o cupon.';
  }

  if (workflowStatus === 'approved') {
    if (resolutionType === 'refund') {
      return 'Ejecutar reembolso y registrar ajuste de caja.';
    }

    if (resolutionType === 'replacement') {
      return 'Registrar ajuste de stock y entrega de reposicion.';
    }
  }

  if (status === 'resolved' || status === 'rejected') {
    return 'Auditar resultado y medir si el cliente volvio a comprar.';
  }

  if (approvalRequired) {
    return 'Solicitar aprobacion del dueno con motivo y evidencia.';
  }

  if (evidenceStatus === 'missing') {
    return 'Completar evidencia antes de resolver.';
  }

  if (resolutionType === 'replacement') {
    return 'Preparar cambio, descontar stock y confirmar entrega.';
  }

  if (resolutionType === 'coupon') {
    return 'Emitir cupon, registrar vigencia y contactar cliente.';
  }

  if (resolutionType === 'refund') {
    return 'Validar cuenta o medio de reembolso y conciliar caja.';
  }

  return 'Definir resolucion formal y responsable.';
};

const buildLine = ({
  auditEvents,
  cashClosures,
  claim,
  ordersById,
  paymentReconciliationReport,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  claim: OrderClaim;
  ordersById: Map<string, AdminOrder>;
  paymentReconciliationReport: PaymentReconciliationReport;
  stockMovements: StockMovement[];
}): ReturnRefundLine => {
  const order = ordersById.get(claim.orderId);
  const workflowStatus = claim.returnRefundWorkflow?.status;
  const resolutionType = getResolutionType(claim);
  const refundAmount = getRefundAmount(claim, resolutionType);
  const auditEventsForClaim = getAuditEventsForClaim(auditEvents, claim);
  const approvedBy = claim.returnRefundWorkflow?.approvedBy ?? getApprovalActor(auditEventsForClaim);
  const approvalRequired =
    !approvedBy &&
    claim.status !== 'resolved' &&
    claim.status !== 'rejected' &&
    workflowStatus !== 'rejected' &&
    workflowStatus !== 'refunded' &&
    workflowStatus !== 'closed' &&
    (
      workflowStatus === 'requested' ||
      resolutionType === 'refund' ||
      refundAmount >= 15 ||
      claim.reason === 'payment_issue'
    );
  const paymentProofStatus = getPaymentProofStatus(order, paymentReconciliationReport);
  const evidenceStatus = getEvidenceStatus(claim, paymentProofStatus);

  return {
    approvalRequired,
    approvedBy,
    auditCount: auditEventsForClaim.length,
    cashLinked: cashClosures.some((closure) => cashLinkedToOrder(closure, claim.orderId)),
    claimId: claim.id,
    customerName: claim.customerName,
    customerPhone: claim.customerPhone,
    evidenceStatus,
    nextAction: getNextAction({ approvalRequired, evidenceStatus, resolutionType, status: claim.status, workflowStatus }),
    orderId: claim.orderId,
    paymentAction: getPaymentAction(order, resolutionType, paymentProofStatus),
    paymentProofStatus,
    reason: claim.reason,
    reasonLabel: getOrderClaimReasonLabel(claim.reason),
    refundAmount,
    resolutionType,
    risk: getRisk({ approvalRequired, evidenceStatus, refundAmount, status: claim.status }),
    status: claim.status,
    statusLabel: getOrderClaimStatusLabel(claim.status),
    stockAction: getStockAction(claim, stockMovements),
    workflowStatus,
    workflowStatusLabel: workflowStatus ? getReturnRefundWorkflowStatusLabel(workflowStatus) : undefined,
  };
};

export const buildReturnsRefundsReport = ({
  auditEvents = [],
  cashClosures = [],
  claims,
  now = new Date(),
  orders,
  paymentReconciliationReport,
  stockMovements = [],
}: {
  auditEvents?: AuditEvent[];
  cashClosures?: CashClosure[];
  claims: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  stockMovements?: StockMovement[];
}): ReturnsRefundsReport => {
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const riskRank: Record<ReturnRefundRisk, number> = { high: 0, medium: 1, low: 2 };
  const lines = claims
    .map((claim) => buildLine({
      auditEvents,
      cashClosures,
      claim,
      ordersById,
      paymentReconciliationReport,
      stockMovements,
    }))
    .sort((first, second) =>
      riskRank[first.risk] - riskRank[second.risk] ||
      first.status.localeCompare(second.status) ||
      second.refundAmount - first.refundAmount,
    );

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      approvalRequiredCount: lines.filter((line) => line.approvalRequired).length,
      cashLinkedCount: lines.filter((line) => line.cashLinked).length,
      couponCount: lines.filter((line) => line.resolutionType === 'coupon').length,
      missingEvidenceCount: lines.filter((line) => line.evidenceStatus === 'missing').length,
      openCount: lines.filter((line) => line.status === 'open' || line.status === 'in_review').length,
      refundExposure: roundMoney(lines.reduce((total, line) => total + line.refundAmount, 0)),
      refundReviewCount: lines.filter((line) => line.resolutionType === 'refund').length,
      replacementCount: lines.filter((line) => line.resolutionType === 'replacement').length,
      stockActionCount: lines.filter((line) => !line.stockAction.startsWith('Sin movimiento')).length,
      totalCases: lines.length,
    },
  };
};
