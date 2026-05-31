import type { AdminOrder, AdminOrderPaymentHistoryEvent } from '../services/adminOrderService';
import type { PaymentMethod, PaymentStatus } from '../types/shop';
import { getAdminOrderDayKey, sortAdminOrdersByRecency } from './adminPerformance';
import { normalizeStoreId } from './multiStore';

export const PAYMENT_RECONCILIATION_DIGITAL_METHODS: PaymentMethod[] = ['Yape', 'Plin'];
export const PAYMENT_RECONCILIATION_STALE_MINUTES = 60;
export const PAYMENT_RECONCILIATION_HIGH_VALUE_THRESHOLD = 500;

export type PaymentReconciliationIssueSeverity = 'high' | 'medium' | 'low';
export type PaymentReconciliationIssueType =
  | 'delivered_unverified_payment'
  | 'duplicate_operation_number'
  | 'duplicate_payment_proof'
  | 'missing_payment_evidence'
  | 'pending_submitted_payment'
  | 'unusual_amount';

export type PaymentReconciliationIssue = {
  detail: string;
  id: string;
  method: PaymentMethod;
  orderId: string;
  recommendedStatus: PaymentStatus;
  relatedOrderIds: string[];
  severity: PaymentReconciliationIssueSeverity;
  title: string;
  type: PaymentReconciliationIssueType;
};

export type DailyPaymentMethodReconciliation = {
  count: number;
  method: PaymentMethod;
  pending: number;
  refunded: number;
  rejected: number;
  reviewRequired: number;
  total: number;
  unconciledCount: number;
  verified: number;
};

export type DailyPaymentReconciliation = {
  day: string;
  issueCount: number;
  methods: Record<PaymentMethod, DailyPaymentMethodReconciliation>;
  total: number;
};

export type PaymentReconciliationReport = {
  dailySummaries: DailyPaymentReconciliation[];
  duplicateOperationCount: number;
  duplicateProofCount: number;
  issueCount: number;
  issues: PaymentReconciliationIssue[];
  issuesByOrderId: Record<string, PaymentReconciliationIssue[]>;
  needsReviewCount: number;
  pendingDigitalAmount: number;
  reviewedAmount: number;
};

const paymentMethods: PaymentMethod[] = ['Efectivo', 'Yape', 'Plin'];
const digitalMethodSet = new Set<PaymentMethod>(PAYMENT_RECONCILIATION_DIGITAL_METHODS);

const isDigitalPaymentOrder = (order: Pick<AdminOrder, 'paymentMethod'>) => digitalMethodSet.has(order.paymentMethod);

const normalizePaymentReference = (value?: string) =>
  value
    ?.split('?')[0]
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '') ?? '';

const getPaymentSubmittedAgeMinutes = (order: AdminOrder, now: Date) => {
  const submittedAt = order.paymentProofSubmittedAt ?? order.createdAt;
  const timestamp = Date.parse(submittedAt);

  if (Number.isNaN(timestamp)) {
    return 0;
  }

  return Math.max(0, Math.floor((now.getTime() - timestamp) / 60000));
};

const createEmptyMethodSummary = (method: PaymentMethod): DailyPaymentMethodReconciliation => ({
  count: 0,
  method,
  pending: 0,
  refunded: 0,
  rejected: 0,
  reviewRequired: 0,
  total: 0,
  unconciledCount: 0,
  verified: 0,
});

const createEmptyDailySummary = (day: string): DailyPaymentReconciliation => ({
  day,
  issueCount: 0,
  methods: paymentMethods.reduce<Record<PaymentMethod, DailyPaymentMethodReconciliation>>(
    (summary, method) => ({
      ...summary,
      [method]: createEmptyMethodSummary(method),
    }),
    {} as Record<PaymentMethod, DailyPaymentMethodReconciliation>,
  ),
  total: 0,
});

const addGroupedOrders = (groups: Map<string, AdminOrder[]>, key: string, order: AdminOrder) => {
  if (!key) {
    return;
  }

  groups.set(key, [...(groups.get(key) ?? []), order]);
};

const addIssue = (
  issues: PaymentReconciliationIssue[],
  issue: Omit<PaymentReconciliationIssue, 'id' | 'recommendedStatus'> & {
    recommendedStatus?: PaymentStatus;
  },
) => {
  issues.push({
    ...issue,
    id: `${issue.type}-${issue.orderId}-${issues.length + 1}`,
    recommendedStatus: issue.recommendedStatus ?? 'review_required',
  });
};

export const summarizePaymentReconciliationIssues = (issues: PaymentReconciliationIssue[]) =>
  issues
    .slice(0, 3)
    .map((issue) => issue.title)
    .join('; ');

export const buildPaymentReconciliationReport = (
  orders: AdminOrder[],
  {
    highValueThreshold = PAYMENT_RECONCILIATION_HIGH_VALUE_THRESHOLD,
    now = new Date(),
  }: {
    highValueThreshold?: number;
    now?: Date;
  } = {},
): PaymentReconciliationReport => {
  const activeOrders = sortAdminOrdersByRecency(orders.filter((order) => order.status !== 'cancelled'));
  const digitalOrders = activeOrders.filter(isDigitalPaymentOrder);
  const operationGroups = new Map<string, AdminOrder[]>();
  const proofGroups = new Map<string, AdminOrder[]>();
  const issues: PaymentReconciliationIssue[] = [];

  digitalOrders.forEach((order) => {
    const operationReference = normalizePaymentReference(order.paymentOperationNumber);
    const proofReference = normalizePaymentReference(order.paymentProofImageUrl);
    const storeId = normalizeStoreId(order.storeId);

    addGroupedOrders(
      operationGroups,
      operationReference ? `${storeId}:${order.paymentMethod}:${operationReference}` : '',
      order,
    );
    addGroupedOrders(proofGroups, proofReference ? `${storeId}:${proofReference}` : '', order);
  });

  operationGroups.forEach((group) => {
    if (group.length <= 1) {
      return;
    }

    const relatedOrderIds = group.map((order) => order.id);

    group.forEach((order) =>
      addIssue(issues, {
        detail: `Operacion ${order.paymentOperationNumber} repetida en ${relatedOrderIds.join(', ')}.`,
        method: order.paymentMethod,
        orderId: order.id,
        relatedOrderIds,
        severity: 'high',
        title: 'Operacion duplicada',
        type: 'duplicate_operation_number',
      }),
    );
  });

  proofGroups.forEach((group) => {
    if (group.length <= 1) {
      return;
    }

    const relatedOrderIds = group.map((order) => order.id);

    group.forEach((order) =>
      addIssue(issues, {
        detail: `El mismo comprobante aparece en ${relatedOrderIds.join(', ')}.`,
        method: order.paymentMethod,
        orderId: order.id,
        relatedOrderIds,
        severity: 'high',
        title: 'Comprobante repetido',
        type: 'duplicate_payment_proof',
      }),
    );
  });

  digitalOrders.forEach((order) => {
    const hasOperation = Boolean(normalizePaymentReference(order.paymentOperationNumber));
    const hasProof = Boolean(normalizePaymentReference(order.paymentProofImageUrl));
    const hasSubmittedEvidence = hasOperation || hasProof || Boolean(order.paymentProofSubmittedAt);

    if (order.paymentTiming === 'now' && !hasSubmittedEvidence) {
      addIssue(issues, {
        detail: 'Pago digital marcado para pagar ahora sin numero de operacion ni imagen.',
        method: order.paymentMethod,
        orderId: order.id,
        relatedOrderIds: [order.id],
        severity: 'medium',
        title: 'Falta comprobante',
        type: 'missing_payment_evidence',
      });
    }

    if (order.paymentStatus === 'pending' && hasSubmittedEvidence) {
      const ageMinutes = getPaymentSubmittedAgeMinutes(order, now);

      if (ageMinutes >= PAYMENT_RECONCILIATION_STALE_MINUTES) {
        addIssue(issues, {
          detail: `Comprobante pendiente hace ${ageMinutes} minutos.`,
          method: order.paymentMethod,
          orderId: order.id,
          relatedOrderIds: [order.id],
          severity: 'medium',
          title: 'Pago pendiente de conciliar',
          type: 'pending_submitted_payment',
        });
      }
    }

    if (
      order.status === 'delivered' &&
      order.paymentStatus !== 'verified' &&
      order.paymentStatus !== 'refunded'
    ) {
      addIssue(issues, {
        detail: 'Pedido entregado sin pago digital verificado.',
        method: order.paymentMethod,
        orderId: order.id,
        relatedOrderIds: [order.id],
        severity: 'high',
        title: 'Entregado no conciliado',
        type: 'delivered_unverified_payment',
      });
    }

    if (order.total <= 0 || order.total >= highValueThreshold) {
      addIssue(issues, {
        detail:
          order.total <= 0
            ? 'El total del pago digital es cero o negativo.'
            : `El total supera el umbral de revision: ${highValueThreshold}.`,
        method: order.paymentMethod,
        orderId: order.id,
        relatedOrderIds: [order.id],
        severity: 'medium',
        title: 'Monto requiere revision',
        type: 'unusual_amount',
      });
    }
  });

  const issuesByOrderId = issues.reduce<Record<string, PaymentReconciliationIssue[]>>((summary, issue) => {
    summary[issue.orderId] = [...(summary[issue.orderId] ?? []), issue];
    return summary;
  }, {});
  const dailySummaryMap = new Map<string, DailyPaymentReconciliation>();

  activeOrders.forEach((order) => {
    const day = getAdminOrderDayKey(order.createdAt);
    const dailySummary = dailySummaryMap.get(day) ?? createEmptyDailySummary(day);
    const methodSummary = dailySummary.methods[order.paymentMethod];

    methodSummary.count += 1;
    methodSummary.total += order.total;
    dailySummary.total += order.total;

    if (order.paymentStatus === 'pending') {
      methodSummary.pending += 1;
    } else if (order.paymentStatus === 'review_required') {
      methodSummary.reviewRequired += 1;
    } else if (order.paymentStatus === 'verified') {
      methodSummary.verified += 1;
    } else if (order.paymentStatus === 'rejected') {
      methodSummary.rejected += 1;
    } else if (order.paymentStatus === 'refunded') {
      methodSummary.refunded += 1;
    }

    if (isDigitalPaymentOrder(order) && ['pending', 'review_required'].includes(order.paymentStatus)) {
      methodSummary.unconciledCount += 1;
    }

    dailySummaryMap.set(day, dailySummary);
  });

  issues.forEach((issue) => {
    const order = activeOrders.find((item) => item.id === issue.orderId);

    if (!order) {
      return;
    }

    const dailySummary = dailySummaryMap.get(getAdminOrderDayKey(order.createdAt));

    if (dailySummary) {
      dailySummary.issueCount += 1;
    }
  });

  const needsReviewOrders = activeOrders.filter((order) => order.paymentStatus === 'review_required');
  const pendingDigitalOrders = digitalOrders.filter((order) =>
    ['pending', 'review_required'].includes(order.paymentStatus),
  );

  return {
    dailySummaries: [...dailySummaryMap.values()].sort((first, second) => second.day.localeCompare(first.day)),
    duplicateOperationCount: issues.filter((issue) => issue.type === 'duplicate_operation_number').length,
    duplicateProofCount: issues.filter((issue) => issue.type === 'duplicate_payment_proof').length,
    issueCount: issues.length,
    issues,
    issuesByOrderId,
    needsReviewCount: needsReviewOrders.length,
    pendingDigitalAmount: pendingDigitalOrders.reduce((total, order) => total + order.total, 0),
    reviewedAmount: needsReviewOrders.reduce((total, order) => total + order.total, 0),
  };
};

export const filterPaymentHistoryByOrder = (
  history: AdminOrderPaymentHistoryEvent[],
  orderId: string,
) => history.filter((event) => event.orderId === orderId);
