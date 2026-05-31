import type {
  AdminOrder,
  AdminOrderStatusHistoryEvent,
} from '../services/adminOrderService';
import type { OrderClaim } from './orderClaims';
import type { OrderPreparationRecord } from './orderPreparationQuality';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type OrderQualityIssueSeverity = 'high' | 'low' | 'medium';
export type OrderQualityIssueStage = 'delivery' | 'payment' | 'post_dispatch' | 'pre_dispatch';
export type OrderQualityIssueType =
  | 'claim'
  | 'delay'
  | 'delivery_evidence'
  | 'missing_product'
  | 'payment_proof'
  | 'preparation_evidence'
  | 'substitution';

export type OrderQualityIssueLine = {
  costImpact: number;
  customerName: string;
  detail: string;
  evidenceStatus: 'complete' | 'missing' | 'partial';
  id: string;
  issueType: OrderQualityIssueType;
  orderId: string;
  preventiveAction: string;
  responsible: string;
  severity: OrderQualityIssueSeverity;
  stage: OrderQualityIssueStage;
};

export type OrderQualityRankingLine = {
  costImpact: number;
  count: number;
  key: string;
  label: string;
  preventiveAction: string;
};

export type AdvancedOrderQualityReport = {
  causeRanking: OrderQualityRankingLine[];
  issues: OrderQualityIssueLine[];
  responsibleRanking: OrderQualityRankingLine[];
  summary: {
    delayedIssueCount: number;
    estimatedCostImpact: number;
    highSeverityCount: number;
    issueCount: number;
    missingProductCount: number;
    paymentProofIssueCount: number;
    postDispatchIssueCount: number;
    preDispatchIssueCount: number;
    substitutionCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const issueLabels: Record<OrderQualityIssueType, string> = {
  claim: 'Reclamo postventa',
  delay: 'Demora operativa',
  delivery_evidence: 'Evidencia de entrega',
  missing_product: 'Producto faltante',
  payment_proof: 'Comprobante observado',
  preparation_evidence: 'Evidencia de preparacion',
  substitution: 'Sustitucion',
};

const preventiveActions: Record<OrderQualityIssueType, string> = {
  claim: 'Cerrar causa raiz, compensacion y seguimiento al cliente.',
  delay: 'Rebalancear cola y responsable antes de la hora limite.',
  delivery_evidence: 'Exigir evidencia antes de cerrar entrega.',
  missing_product: 'Validar stock reservado antes de confirmar pedido.',
  payment_proof: 'Conciliar pago antes de preparar o despachar.',
  preparation_evidence: 'Tomar foto de preparacion antes de marcar listo.',
  substitution: 'Aprobar sustitucion con cliente antes de empacar.',
};

const getOrderAgeMinutes = (order: AdminOrder, now: Date) => {
  const createdAt = Date.parse(order.createdAt);

  return Number.isNaN(createdAt) ? 0 : Math.max(0, Math.floor((now.getTime() - createdAt) / 60000));
};

const getOrderItemPrice = (order: AdminOrder, productId: string) =>
  order.items.find((item) => item.productId === productId)?.price ?? 0;

const addRanking = (
  rankings: Map<string, OrderQualityRankingLine>,
  key: string,
  label: string,
  costImpact: number,
  preventiveAction: string,
) => {
  const current = rankings.get(key) ?? {
    costImpact: 0,
    count: 0,
    key,
    label,
    preventiveAction,
  };

  rankings.set(key, {
    ...current,
    costImpact: roundMoney(current.costImpact + costImpact),
    count: current.count + 1,
  });
};

const finalizeRanking = (rankings: Map<string, OrderQualityRankingLine>) =>
  [...rankings.values()].sort((first, second) =>
    second.count - first.count ||
    second.costImpact - first.costImpact ||
    first.label.localeCompare(second.label),
  );

const getDeliveredEvent = (events: AdminOrderStatusHistoryEvent[]) =>
  events.find((event) => event.nextStatus === 'delivered');

export const buildAdvancedOrderQualityReport = ({
  claims,
  now = new Date(),
  orders,
  paymentReconciliationReport,
  preparations,
  statusHistory = [],
}: {
  claims: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  preparations: OrderPreparationRecord[];
  statusHistory?: AdminOrderStatusHistoryEvent[];
}): AdvancedOrderQualityReport => {
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const latestPreparationByOrderId = new Map<string, OrderPreparationRecord>();
  const statusHistoryByOrderId = statusHistory.reduce<Record<string, AdminOrderStatusHistoryEvent[]>>((groups, event) => {
    groups[event.orderId] = [...(groups[event.orderId] ?? []), event];
    return groups;
  }, {});
  const issues: OrderQualityIssueLine[] = [];

  preparations.forEach((preparation) => {
    const current = latestPreparationByOrderId.get(preparation.orderId);

    if (!current || Date.parse(preparation.updatedAt) > Date.parse(current.updatedAt)) {
      latestPreparationByOrderId.set(preparation.orderId, preparation);
    }
  });

  latestPreparationByOrderId.forEach((preparation, orderId) => {
    const order = orderById.get(orderId);

    if (!order) {
      return;
    }

    (preparation.checklist.productLines ?? []).forEach((line) => {
      if (line.missingQuantity > 0) {
        const costImpact = getOrderItemPrice(order, line.productId) * line.missingQuantity;

        issues.push({
          costImpact: roundMoney(costImpact),
          customerName: order.customerName,
          detail: `${line.productName}: faltan ${line.missingQuantity} de ${line.expectedQuantity}.`,
          evidenceStatus: preparation.photoUri ? 'partial' : 'missing',
          id: `missing-${order.id}-${line.productId}`,
          issueType: 'missing_product',
          orderId: order.id,
          preventiveAction: preventiveActions.missing_product,
          responsible: preparation.preparedBy,
          severity: line.missingQuantity >= line.expectedQuantity ? 'high' : 'medium',
          stage: 'pre_dispatch',
        });
      }

      if (line.substitutedWith?.trim()) {
        issues.push({
          costImpact: roundMoney(Math.max(0, getOrderItemPrice(order, line.productId) * line.checkedQuantity * 0.1)),
          customerName: order.customerName,
          detail: `${line.productName} sustituido por ${line.substitutedWith}.`,
          evidenceStatus: preparation.checklist.substitutionsApproved ? 'complete' : 'partial',
          id: `substitution-${order.id}-${line.productId}`,
          issueType: 'substitution',
          orderId: order.id,
          preventiveAction: preventiveActions.substitution,
          responsible: preparation.preparedBy,
          severity: preparation.checklist.substitutionsApproved ? 'low' : 'medium',
          stage: 'pre_dispatch',
        });
      }
    });

    if (!preparation.photoUri && order.status !== 'cancelled') {
      issues.push({
        costImpact: 0,
        customerName: order.customerName,
        detail: 'Pedido preparado sin foto o evidencia de empaque.',
        evidenceStatus: 'missing',
        id: `prep-evidence-${order.id}`,
        issueType: 'preparation_evidence',
        orderId: order.id,
        preventiveAction: preventiveActions.preparation_evidence,
        responsible: preparation.preparedBy,
        severity: order.status === 'delivered' ? 'medium' : 'low',
        stage: 'pre_dispatch',
      });
    }

    if (order.status === 'delivered' && !preparation.deliveryEvidenceUri && !getDeliveredEvent(statusHistoryByOrderId[order.id] ?? [])) {
      issues.push({
        costImpact: 0,
        customerName: order.customerName,
        detail: 'Pedido entregado sin evidencia de entrega ni evento auditado.',
        evidenceStatus: 'missing',
        id: `delivery-evidence-${order.id}`,
        issueType: 'delivery_evidence',
        orderId: order.id,
        preventiveAction: preventiveActions.delivery_evidence,
        responsible: order.courierEmail ?? 'Sin repartidor',
        severity: 'medium',
        stage: 'delivery',
      });
    }
  });

  claims
    .filter((claim) => claim.status !== 'rejected')
    .forEach((claim) => {
      const order = orderById.get(claim.orderId);
      const costImpact = claim.compensation?.amount ?? claim.total * 0.05;

      issues.push({
        costImpact: roundMoney(costImpact),
        customerName: claim.customerName,
        detail: claim.impact.summary,
        evidenceStatus: claim.photoUri ? 'complete' : 'partial',
        id: `claim-${claim.id}`,
        issueType: 'claim',
        orderId: claim.orderId,
        preventiveAction: preventiveActions.claim,
        responsible: claim.assignedTo ?? order?.courierEmail ?? 'Sin responsable',
        severity: claim.status === 'open' ? 'high' : 'medium',
        stage: order?.status === 'delivered' ? 'post_dispatch' : 'pre_dispatch',
      });
    });

  orders
    .filter((order) => order.status !== 'cancelled' && order.status !== 'delivered')
    .filter((order) => getOrderAgeMinutes(order, now) >= (order.status === 'ready' ? 90 : 120))
    .forEach((order) => {
      const ageMinutes = getOrderAgeMinutes(order, now);

      issues.push({
        costImpact: roundMoney(order.total * (ageMinutes >= 240 ? 0.06 : 0.03)),
        customerName: order.customerName,
        detail: `${ageMinutes} min sin cerrar en estado ${order.status}.`,
        evidenceStatus: 'partial',
        id: `delay-${order.id}`,
        issueType: 'delay',
        orderId: order.id,
        preventiveAction: preventiveActions.delay,
        responsible: order.courierEmail ?? 'Operaciones',
        severity: ageMinutes >= 240 ? 'high' : 'medium',
        stage: order.status === 'ready' ? 'delivery' : 'pre_dispatch',
      });
    });

  paymentReconciliationReport.issues.forEach((issue) => {
    const order = orderById.get(issue.orderId);

    issues.push({
      costImpact: 0,
      customerName: order?.customerName ?? issue.orderId,
      detail: issue.detail,
      evidenceStatus: issue.type === 'missing_payment_evidence' ? 'missing' : 'partial',
      id: `payment-${issue.id}`,
      issueType: 'payment_proof',
      orderId: issue.orderId,
      preventiveAction: preventiveActions.payment_proof,
      responsible: 'Caja',
      severity: issue.severity,
      stage: 'payment',
    });
  });

  const causeRanking = new Map<string, OrderQualityRankingLine>();
  const responsibleRanking = new Map<string, OrderQualityRankingLine>();

  issues.forEach((issue) => {
    addRanking(causeRanking, issue.issueType, issueLabels[issue.issueType], issue.costImpact, issue.preventiveAction);
    addRanking(responsibleRanking, issue.responsible, issue.responsible, issue.costImpact, issue.preventiveAction);
  });

  const estimatedCostImpact = roundMoney(issues.reduce((total, issue) => total + issue.costImpact, 0));

  return {
    causeRanking: finalizeRanking(causeRanking),
    issues: issues.sort((first, second) =>
      (second.severity === 'high' ? 1 : 0) - (first.severity === 'high' ? 1 : 0) ||
      second.costImpact - first.costImpact ||
      first.orderId.localeCompare(second.orderId),
    ),
    responsibleRanking: finalizeRanking(responsibleRanking),
    summary: {
      delayedIssueCount: issues.filter((issue) => issue.issueType === 'delay').length,
      estimatedCostImpact,
      highSeverityCount: issues.filter((issue) => issue.severity === 'high').length,
      issueCount: issues.length,
      missingProductCount: issues.filter((issue) => issue.issueType === 'missing_product').length,
      paymentProofIssueCount: issues.filter((issue) => issue.issueType === 'payment_proof').length,
      postDispatchIssueCount: issues.filter((issue) => issue.stage === 'post_dispatch' || issue.stage === 'delivery').length,
      preDispatchIssueCount: issues.filter((issue) => issue.stage === 'pre_dispatch').length,
      substitutionCount: issues.filter((issue) => issue.issueType === 'substitution').length,
    },
  };
};
