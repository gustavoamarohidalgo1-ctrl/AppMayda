import type { PaymentMethod } from '../types/shop';
import { DEFAULT_STORE_ID, isSameStore, normalizeStoreId } from './multiStore';

export type CashClosePaymentInput = {
  countedTotal: number;
  expectedTotal: number;
  method: PaymentMethod;
};

export type CashCloseDraft = {
  countedTotal: number;
  difference: number;
  expectedTotal: number;
  payments: Array<CashClosePaymentInput & { difference: number }>;
};

export type CashShiftStatus = 'closed' | 'open';
export type CashShiftWorkflowStatus =
  | 'approved'
  | 'counted'
  | 'locked'
  | 'open'
  | 'reopened'
  | 'review_required';
export type CashShiftWorkflowEvent =
  | 'approve'
  | 'count'
  | 'lock'
  | 'reopen'
  | 'request_review';

export type CashShift = {
  approvedAt?: string;
  approvedBy?: string;
  businessDate: string;
  closedAt?: string;
  closedBy?: string;
  closureId?: string;
  closingNote?: string;
  id: string;
  openedAt: string;
  openedBy: string;
  openingNote?: string;
  reopenedAt?: string;
  reopenedBy?: string;
  reopenReason?: string;
  reviewRequestedAt?: string;
  reviewRequestedBy?: string;
  reviewStatus?: CashShiftWorkflowStatus;
  reviewedAt?: string;
  reviewedBy?: string;
  status: CashShiftStatus;
  storeId?: string;
};

type CashClosureLockRecord = {
  businessDate?: string;
  difference?: number;
  differenceReason?: string;
  id: string;
  notes?: string;
  snapshot?: {
    orders: Array<{ id: string }>;
  };
  storeId?: string;
};

export const calculateCashCloseDraft = (payments: CashClosePaymentInput[]): CashCloseDraft => {
  const normalizedPayments = payments.map((payment) => ({
    ...payment,
    countedTotal: Math.max(0, payment.countedTotal),
    difference: payment.countedTotal - payment.expectedTotal,
    expectedTotal: Math.max(0, payment.expectedTotal),
  }));
  const expectedTotal = normalizedPayments.reduce((total, payment) => total + payment.expectedTotal, 0);
  const countedTotal = normalizedPayments.reduce((total, payment) => total + payment.countedTotal, 0);

  return {
    countedTotal,
    difference: countedTotal - expectedTotal,
    expectedTotal,
    payments: normalizedPayments,
  };
};

export const createBusinessDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

export const getOpenCashShift = (
  shifts: CashShift[],
  businessDate = createBusinessDateKey(),
  storeId = DEFAULT_STORE_ID,
) =>
  shifts.find(
    (shift) => shift.status === 'open' && shift.businessDate === businessDate && isSameStore(shift.storeId, storeId),
  );

export const createCashShift = ({
  businessDate = createBusinessDateKey(),
  openedAt = new Date().toISOString(),
  openedBy,
  openingNote = '',
  storeId = DEFAULT_STORE_ID,
}: {
  businessDate?: string;
  openedAt?: string;
  openedBy: string;
  openingNote?: string;
  storeId?: string;
}): CashShift => ({
  businessDate,
  id: `shift-${normalizeStoreId(storeId)}-${businessDate}-${Date.parse(openedAt) || Date.now()}`,
  openedAt,
  openedBy,
  openingNote: openingNote.trim() || undefined,
  reviewStatus: 'open',
  status: 'open',
  storeId: normalizeStoreId(storeId),
});

export const closeCashShift = ({
  closedAt = new Date().toISOString(),
  closedBy,
  closure,
  shift,
}: {
  closedAt?: string;
  closedBy: string;
  closure: Pick<CashClosureLockRecord, 'difference' | 'id' | 'notes'>;
  shift: CashShift;
}): CashShift => ({
  ...shift,
  closedAt,
  closedBy,
  closureId: closure.id,
  closingNote: closure.notes || undefined,
  reviewStatus: Math.abs(closure.difference ?? 0) >= 0.01 ? 'review_required' : 'counted',
  reviewRequestedAt: Math.abs(closure.difference ?? 0) >= 0.01 ? closedAt : undefined,
  reviewRequestedBy: Math.abs(closure.difference ?? 0) >= 0.01 ? closedBy : undefined,
  status: 'closed',
});

const allowedCashShiftWorkflowTransitions: Record<CashShiftWorkflowStatus, CashShiftWorkflowEvent[]> = {
  approved: ['lock', 'reopen'],
  counted: ['approve', 'lock', 'request_review'],
  locked: ['reopen'],
  open: ['count', 'request_review'],
  reopened: ['count', 'request_review'],
  review_required: ['approve', 'reopen'],
};

export const getCashShiftWorkflowStatus = (shift: CashShift): CashShiftWorkflowStatus =>
  shift.reviewStatus ?? (shift.status === 'open' ? 'open' : 'counted');

export const canTransitionCashShiftWorkflow = (
  shift: CashShift,
  event: CashShiftWorkflowEvent,
) => allowedCashShiftWorkflowTransitions[getCashShiftWorkflowStatus(shift)].includes(event);

export const transitionCashShiftWorkflow = ({
  actor,
  at = new Date().toISOString(),
  event,
  reason,
  shift,
}: {
  actor: string;
  at?: string;
  event: CashShiftWorkflowEvent;
  reason?: string;
  shift: CashShift;
}): CashShift => {
  if (!canTransitionCashShiftWorkflow(shift, event)) {
    throw new Error(`Invalid cash shift workflow transition: ${getCashShiftWorkflowStatus(shift)} -> ${event}`);
  }

  if (event === 'count') {
    return {
      ...shift,
      reviewStatus: 'counted',
      reviewedAt: at,
      reviewedBy: actor,
    };
  }

  if (event === 'request_review') {
    return {
      ...shift,
      reviewRequestedAt: at,
      reviewRequestedBy: actor,
      reviewStatus: 'review_required',
    };
  }

  if (event === 'approve') {
    return {
      ...shift,
      approvedAt: at,
      approvedBy: actor,
      reviewStatus: 'approved',
      reviewedAt: at,
      reviewedBy: actor,
    };
  }

  if (event === 'lock') {
    return {
      ...shift,
      reviewStatus: 'locked',
    };
  }

  return {
    ...shift,
    reopenedAt: at,
    reopenedBy: actor,
    reopenReason: reason?.trim() || undefined,
    reviewStatus: 'reopened',
    status: 'open',
  };
};

export const isOrderLockedByCashClosure = (orderId: string, closures: CashClosureLockRecord[]) =>
  closures.some((closure) => closure.snapshot?.orders.some((order) => order.id === orderId));

export const getCashClosureForOrder = <Closure extends CashClosureLockRecord>(
  orderId: string,
  closures: Closure[],
) => closures.find((closure) => closure.snapshot?.orders.some((order) => order.id === orderId));

export const isCashDifferenceReasonRequired = (
  closure: Pick<CashClosureLockRecord, 'difference' | 'differenceReason'>,
) => Math.abs(closure.difference ?? 0) >= 0.01 && !closure.differenceReason?.trim();
