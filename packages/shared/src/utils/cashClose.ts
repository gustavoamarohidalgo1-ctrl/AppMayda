import type { PaymentMethod } from '../types/shop';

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

export type CashShift = {
  businessDate: string;
  closedAt?: string;
  closedBy?: string;
  closureId?: string;
  closingNote?: string;
  id: string;
  openedAt: string;
  openedBy: string;
  openingNote?: string;
  status: CashShiftStatus;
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

export const getOpenCashShift = (shifts: CashShift[], businessDate = createBusinessDateKey()) =>
  shifts.find((shift) => shift.status === 'open' && shift.businessDate === businessDate);

export const createCashShift = ({
  businessDate = createBusinessDateKey(),
  openedAt = new Date().toISOString(),
  openedBy,
  openingNote = '',
}: {
  businessDate?: string;
  openedAt?: string;
  openedBy: string;
  openingNote?: string;
}): CashShift => ({
  businessDate,
  id: `shift-${businessDate}-${Date.parse(openedAt) || Date.now()}`,
  openedAt,
  openedBy,
  openingNote: openingNote.trim() || undefined,
  status: 'open',
});

export const closeCashShift = ({
  closedAt = new Date().toISOString(),
  closedBy,
  closure,
  shift,
}: {
  closedAt?: string;
  closedBy: string;
  closure: Pick<CashClosureLockRecord, 'id' | 'notes'>;
  shift: CashShift;
}): CashShift => ({
  ...shift,
  closedAt,
  closedBy,
  closureId: closure.id,
  closingNote: closure.notes || undefined,
  status: 'closed',
});

export const isOrderLockedByCashClosure = (orderId: string, closures: CashClosureLockRecord[]) =>
  closures.some((closure) => closure.snapshot?.orders.some((order) => order.id === orderId));

export const getCashClosureForOrder = <Closure extends CashClosureLockRecord>(
  orderId: string,
  closures: Closure[],
) => closures.find((closure) => closure.snapshot?.orders.some((order) => order.id === orderId));

export const isCashDifferenceReasonRequired = (
  closure: Pick<CashClosureLockRecord, 'difference' | 'differenceReason'>,
) => Math.abs(closure.difference ?? 0) >= 0.01 && !closure.differenceReason?.trim();
