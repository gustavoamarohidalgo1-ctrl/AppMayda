import type { AdminOrder, AdminOrderPaymentHistoryEvent } from '../services/adminOrderService';
import type { PaymentMethod, PaymentStatus } from '../types/shop';
import { getAdminOrderDayKey, sortAdminOrdersByRecency } from './adminPerformance';
import { normalizeStoreId } from './multiStore';

export const DIGITAL_PAYMENT_LEDGER_METHODS: PaymentMethod[] = ['Yape', 'Plin'];

export type DigitalPaymentLedgerStatus =
  | 'approved'
  | 'pending'
  | 'refunded'
  | 'rejected'
  | 'review_required';

export type DigitalPaymentLedgerIssueType =
  | 'amount_variance'
  | 'duplicate_operation_number'
  | 'duplicate_payment_proof'
  | 'missing_payment_evidence'
  | 'refunded_payment'
  | 'rejected_payment';

export type DigitalPaymentLedgerIssue = {
  detail: string;
  id: string;
  relatedOrderIds: string[];
  type: DigitalPaymentLedgerIssueType;
};

export type DigitalPaymentLedgerAuditEvent = {
  actorEmail: string;
  changedAt: string;
  nextStatus: DigitalPaymentLedgerStatus;
  note?: string;
  previousStatus?: DigitalPaymentLedgerStatus;
  source: string;
};

export type DigitalPaymentLedgerEntry = {
  auditTrail: DigitalPaymentLedgerAuditEvent[];
  expectedAmount: number;
  id: string;
  issues: DigitalPaymentLedgerIssue[];
  method: Extract<PaymentMethod, 'Yape' | 'Plin'>;
  operationNumber?: string;
  orderId: string;
  proofPath?: string;
  receivedAmount: number;
  reconciliationDay: string;
  refundAmount: number;
  reviewedAt?: string;
  reviewedBy?: string;
  status: DigitalPaymentLedgerStatus;
  storeId: string;
  submittedAt?: string;
};

export type DigitalPaymentLedgerMethodSummary = {
  approved: number;
  count: number;
  expectedAmount: number;
  method: Extract<PaymentMethod, 'Yape' | 'Plin'>;
  pending: number;
  receivedAmount: number;
  refunded: number;
  refundAmount: number;
  rejected: number;
  reviewRequired: number;
  variance: number;
};

export type DigitalPaymentLedgerDailySummary = {
  day: string;
  duplicateCount: number;
  expectedAmount: number;
  issueCount: number;
  methods: Record<Extract<PaymentMethod, 'Yape' | 'Plin'>, DigitalPaymentLedgerMethodSummary>;
  netAmount: number;
  receivedAmount: number;
  refundAmount: number;
  storeId: string;
  variance: number;
};

export type DigitalPaymentLedgerSummary = {
  approved: number;
  duplicateCount: number;
  expectedAmount: number;
  issueCount: number;
  pending: number;
  receivedAmount: number;
  refunded: number;
  refundAmount: number;
  rejected: number;
  reviewRequired: number;
  variance: number;
};

export type DigitalPaymentLedgerReport = {
  dailySummaries: DigitalPaymentLedgerDailySummary[];
  entries: DigitalPaymentLedgerEntry[];
  entriesByOrderId: Record<string, DigitalPaymentLedgerEntry>;
  issuesByOrderId: Record<string, DigitalPaymentLedgerIssue[]>;
  summary: DigitalPaymentLedgerSummary;
};

type BuildDigitalPaymentLedgerOptions = {
  history?: AdminOrderPaymentHistoryEvent[];
  receivedAmountsByOrderId?: Record<string, number>;
  refundAmountsByOrderId?: Record<string, number>;
};

const digitalMethodSet = new Set<PaymentMethod>(DIGITAL_PAYMENT_LEDGER_METHODS);

const normalizePaymentReference = (value?: string) =>
  value
    ?.split('?')[0]
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '') ?? '';

const toLedgerStatus = (paymentStatus: PaymentStatus): DigitalPaymentLedgerStatus => {
  if (paymentStatus === 'verified') {
    return 'approved';
  }

  return paymentStatus;
};

const createEmptyMethodSummary = (
  method: Extract<PaymentMethod, 'Yape' | 'Plin'>,
): DigitalPaymentLedgerMethodSummary => ({
  approved: 0,
  count: 0,
  expectedAmount: 0,
  method,
  pending: 0,
  receivedAmount: 0,
  refunded: 0,
  refundAmount: 0,
  rejected: 0,
  reviewRequired: 0,
  variance: 0,
});

const createEmptyDailySummary = (storeId: string, day: string): DigitalPaymentLedgerDailySummary => ({
  day,
  duplicateCount: 0,
  expectedAmount: 0,
  issueCount: 0,
  methods: {
    Plin: createEmptyMethodSummary('Plin'),
    Yape: createEmptyMethodSummary('Yape'),
  },
  netAmount: 0,
  receivedAmount: 0,
  refundAmount: 0,
  storeId,
  variance: 0,
});

const createLedgerIssue = (
  type: DigitalPaymentLedgerIssueType,
  orderId: string,
  detail: string,
  relatedOrderIds: string[],
): DigitalPaymentLedgerIssue => ({
  detail,
  id: `${type}-${orderId}`,
  relatedOrderIds,
  type,
});

const groupEntriesByReference = (
  entries: DigitalPaymentLedgerEntry[],
  getReference: (entry: DigitalPaymentLedgerEntry) => string,
) => {
  const groups = new Map<string, DigitalPaymentLedgerEntry[]>();

  entries.forEach((entry) => {
    const reference = getReference(entry);

    if (!reference) {
      return;
    }

    groups.set(reference, [...(groups.get(reference) ?? []), entry]);
  });

  return groups;
};

const buildAuditTrail = (
  orderId: string,
  history: AdminOrderPaymentHistoryEvent[] = [],
): DigitalPaymentLedgerAuditEvent[] =>
  history
    .filter((event) => event.orderId === orderId)
    .map((event) => ({
      actorEmail: event.actorEmail,
      changedAt: event.changedAt,
      nextStatus: toLedgerStatus(event.nextPaymentStatus),
      note: event.note,
      previousStatus: event.previousPaymentStatus ? toLedgerStatus(event.previousPaymentStatus) : undefined,
      source: event.source,
    }))
    .sort((first, second) => Date.parse(first.changedAt) - Date.parse(second.changedAt));

const addStatusToSummary = (
  summary: Pick<
    DigitalPaymentLedgerSummary | DigitalPaymentLedgerMethodSummary,
    'approved' | 'pending' | 'refunded' | 'rejected' | 'reviewRequired'
  >,
  status: DigitalPaymentLedgerStatus,
) => {
  if (status === 'approved') {
    summary.approved += 1;
  } else if (status === 'pending') {
    summary.pending += 1;
  } else if (status === 'refunded') {
    summary.refunded += 1;
  } else if (status === 'rejected') {
    summary.rejected += 1;
  } else if (status === 'review_required') {
    summary.reviewRequired += 1;
  }
};

export const buildDigitalPaymentLedgerEntries = (
  orders: AdminOrder[],
  {
    history = [],
    receivedAmountsByOrderId = {},
    refundAmountsByOrderId = {},
  }: BuildDigitalPaymentLedgerOptions = {},
): DigitalPaymentLedgerEntry[] => {
  const entries = sortAdminOrdersByRecency(
    orders.filter((order) => order.status !== 'cancelled' && digitalMethodSet.has(order.paymentMethod)),
  ).map((order): DigitalPaymentLedgerEntry => {
    const status = toLedgerStatus(order.paymentStatus);
    const expectedAmount = Math.max(0, order.total);
    const receivedAmount = Math.max(
      0,
      receivedAmountsByOrderId[order.id] ?? (status === 'rejected' ? 0 : expectedAmount),
    );
    const refundAmount = Math.max(
      0,
      refundAmountsByOrderId[order.id] ?? (status === 'refunded' ? expectedAmount : 0),
    );
    const auditTrail = buildAuditTrail(order.id, history);
    const reviewEvent = [...auditTrail]
      .reverse()
      .find((event) => event.nextStatus !== 'pending');

    return {
      auditTrail,
      expectedAmount,
      id: `digital-payment-${order.id}`,
      issues: [],
      method: order.paymentMethod as Extract<PaymentMethod, 'Yape' | 'Plin'>,
      operationNumber: order.paymentOperationNumber?.trim() || undefined,
      orderId: order.id,
      proofPath: order.paymentProofImageUrl?.split('?')[0].trim() || undefined,
      receivedAmount,
      reconciliationDay: getAdminOrderDayKey(order.paymentProofSubmittedAt ?? order.createdAt),
      refundAmount,
      reviewedAt: reviewEvent?.changedAt,
      reviewedBy: reviewEvent?.actorEmail || undefined,
      status,
      storeId: normalizeStoreId(order.storeId),
      submittedAt: order.paymentProofSubmittedAt,
    };
  });

  const operationGroups = groupEntriesByReference(entries, (entry) => {
    const operationReference = normalizePaymentReference(entry.operationNumber);

    return operationReference ? `${entry.storeId}:${entry.method}:${operationReference}` : '';
  });
  const proofGroups = groupEntriesByReference(entries, (entry) => {
    const proofReference = normalizePaymentReference(entry.proofPath);

    return proofReference ? `${entry.storeId}:${proofReference}` : '';
  });

  operationGroups.forEach((group) => {
    if (group.length <= 1) {
      return;
    }

    const relatedOrderIds = group.map((entry) => entry.orderId);

    group.forEach((entry) => {
      entry.issues.push(
        createLedgerIssue(
          'duplicate_operation_number',
          entry.orderId,
          `Operacion ${entry.operationNumber} repetida en ${relatedOrderIds.join(', ')}.`,
          relatedOrderIds,
        ),
      );
    });
  });

  proofGroups.forEach((group) => {
    if (group.length <= 1) {
      return;
    }

    const relatedOrderIds = group.map((entry) => entry.orderId);

    group.forEach((entry) => {
      entry.issues.push(
        createLedgerIssue(
          'duplicate_payment_proof',
          entry.orderId,
          `Comprobante repetido en ${relatedOrderIds.join(', ')}.`,
          relatedOrderIds,
        ),
      );
    });
  });

  entries.forEach((entry) => {
    if (!entry.operationNumber && !entry.proofPath) {
      entry.issues.push(
        createLedgerIssue(
          'missing_payment_evidence',
          entry.orderId,
          'Pago digital sin numero de operacion ni comprobante.',
          [entry.orderId],
        ),
      );
    }

    if (Math.abs(entry.expectedAmount - entry.receivedAmount) >= 0.01) {
      entry.issues.push(
        createLedgerIssue(
          'amount_variance',
          entry.orderId,
          'El monto esperado no cuadra con lo recibido y reembolsado.',
          [entry.orderId],
        ),
      );
    }

    if (entry.status === 'rejected') {
      entry.issues.push(
        createLedgerIssue('rejected_payment', entry.orderId, 'Pago rechazado pendiente de seguimiento.', [entry.orderId]),
      );
    }

    if (entry.status === 'refunded') {
      entry.issues.push(
        createLedgerIssue('refunded_payment', entry.orderId, 'Pago reembolsado; revisar cierre diario.', [entry.orderId]),
      );
    }
  });

  return entries;
};

export const buildDigitalPaymentLedgerSummary = (
  entries: DigitalPaymentLedgerEntry[],
): Pick<DigitalPaymentLedgerReport, 'dailySummaries' | 'issuesByOrderId' | 'summary'> => {
  const dailySummaryMap = new Map<string, DigitalPaymentLedgerDailySummary>();
  const issuesByOrderId: Record<string, DigitalPaymentLedgerIssue[]> = {};
  const summary: DigitalPaymentLedgerSummary = {
    approved: 0,
    duplicateCount: 0,
    expectedAmount: 0,
    issueCount: 0,
    pending: 0,
    receivedAmount: 0,
    refunded: 0,
    refundAmount: 0,
    rejected: 0,
    reviewRequired: 0,
    variance: 0,
  };

  entries.forEach((entry) => {
    const dailyKey = `${entry.storeId}:${entry.reconciliationDay}`;
    const dailySummary =
      dailySummaryMap.get(dailyKey) ?? createEmptyDailySummary(entry.storeId, entry.reconciliationDay);
    const methodSummary = dailySummary.methods[entry.method];
    const netAmount = entry.receivedAmount - entry.refundAmount;
    const variance = entry.expectedAmount - entry.receivedAmount;
    const duplicateCount = entry.issues.filter((issue) =>
      issue.type === 'duplicate_operation_number' || issue.type === 'duplicate_payment_proof',
    ).length;

    methodSummary.count += 1;
    methodSummary.expectedAmount += entry.expectedAmount;
    methodSummary.receivedAmount += entry.receivedAmount;
    methodSummary.refundAmount += entry.refundAmount;
    methodSummary.variance += variance;
    addStatusToSummary(methodSummary, entry.status);

    dailySummary.duplicateCount += duplicateCount;
    dailySummary.expectedAmount += entry.expectedAmount;
    dailySummary.issueCount += entry.issues.length;
    dailySummary.netAmount += netAmount;
    dailySummary.receivedAmount += entry.receivedAmount;
    dailySummary.refundAmount += entry.refundAmount;
    dailySummary.variance += variance;

    summary.duplicateCount += duplicateCount;
    summary.expectedAmount += entry.expectedAmount;
    summary.issueCount += entry.issues.length;
    summary.receivedAmount += entry.receivedAmount;
    summary.refundAmount += entry.refundAmount;
    summary.variance += variance;
    addStatusToSummary(summary, entry.status);

    issuesByOrderId[entry.orderId] = entry.issues;
    dailySummaryMap.set(dailyKey, dailySummary);
  });

  return {
    dailySummaries: [...dailySummaryMap.values()].sort((first, second) => {
      const dayDelta = second.day.localeCompare(first.day);

      return dayDelta || first.storeId.localeCompare(second.storeId);
    }),
    issuesByOrderId,
    summary,
  };
};

export const reconcileDigitalPaymentLedger = (
  orders: AdminOrder[],
  options: BuildDigitalPaymentLedgerOptions = {},
): DigitalPaymentLedgerReport => {
  const entries = buildDigitalPaymentLedgerEntries(orders, options);
  const summary = buildDigitalPaymentLedgerSummary(entries);

  return {
    ...summary,
    entries,
    entriesByOrderId: entries.reduce<Record<string, DigitalPaymentLedgerEntry>>((ledgerEntries, entry) => {
      ledgerEntries[entry.orderId] = entry;
      return ledgerEntries;
    }, {}),
  };
};

export const summarizeDigitalPaymentLedgerIssues = (issues: DigitalPaymentLedgerIssue[]) =>
  issues
    .slice(0, 3)
    .map((issue) => issue.detail)
    .join('; ');
