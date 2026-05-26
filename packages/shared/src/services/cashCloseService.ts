import type { DeliveryMethod, OrderStatus, PaymentMethod, PaymentStatus } from '../types/shop';
import { syncCashCloseRpc } from '../utils/adminRpcSync';
import type { OperatingExpense } from '../utils/accounting';
import { sumOperatingExpenses } from '../utils/accounting';
import { calculateCashCloseDraft, createBusinessDateKey, type CashClosePaymentInput, type CashShift } from '../utils/cashClose';
import { upsertOutboxEntry } from './outboxService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

const CASH_CLOSURES_STORAGE_KEY = '@appmayda/cash-closures';
const CASH_SHIFTS_STORAGE_KEY = '@appmayda/cash-shifts';

export type { CashShift, CashShiftStatus } from '../utils/cashClose';

export type CashClosure = {
  businessDate: string;
  closedAt: string;
  closedBy?: string;
  countedTotal: number;
  difference: number;
  differenceReason?: string;
  expectedTotal: number;
  expenseTotal?: number;
  expenses?: OperatingExpense[];
  id: string;
  notes: string;
  openedAt?: string;
  openedBy?: string;
  openingNote?: string;
  payments: Array<CashClosePaymentInput & { difference: number }>;
  shiftId?: string;
  snapshot?: CashClosureSnapshot;
};

export type CashClosureSnapshotOrder = {
  createdAt: string;
  customerName: string;
  customerPhone: string;
  deliveryFee?: number;
  deliveryMethod: DeliveryMethod;
  discount?: number;
  id: string;
  items: Array<{
    price: number;
    productId: string;
    productName: string;
    quantity: number;
  }>;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotal?: number;
  total: number;
};

export type CashClosureSnapshot = {
  generatedAt: string;
  orders: CashClosureSnapshotOrder[];
  summary: {
    billableOrders: number;
    cancelledOrders: number;
    byPayment: Array<{ count: number; method: PaymentMethod; total: number }>;
    paidOrders: number;
    paidTotal: number;
    expenseTotal?: number;
    netSalesAfterExpenses?: number;
    pendingCashOrders: number;
    pendingCashTotal: number;
    totalOrders: number;
    totalSales: number;
  };
};

export const createCashClosure = ({
  businessDate = createBusinessDateKey(),
  closedAt = new Date().toISOString(),
  closedBy,
  differenceReason = '',
  notes = '',
  openedAt,
  openedBy,
  openingNote,
  payments,
  shiftId,
  snapshot,
  expenses = [],
}: {
  businessDate?: string;
  closedAt?: string;
  closedBy?: string;
  differenceReason?: string;
  notes?: string;
  openedAt?: string;
  openedBy?: string;
  openingNote?: string;
  payments: CashClosePaymentInput[];
  shiftId?: string;
  snapshot?: CashClosureSnapshot;
  expenses?: OperatingExpense[];
}): CashClosure => {
  const draft = calculateCashCloseDraft(payments);
  const expenseTotal = sumOperatingExpenses(expenses);

  return {
    businessDate,
    closedAt,
    closedBy,
    countedTotal: draft.countedTotal,
    difference: draft.difference,
    differenceReason: differenceReason.trim() || undefined,
    expectedTotal: draft.expectedTotal,
    expenseTotal,
    expenses,
    id: `cash-${businessDate}`,
    notes: notes.trim(),
    openedAt,
    openedBy,
    openingNote: openingNote?.trim() || undefined,
    payments: draft.payments,
    shiftId,
    snapshot,
  };
};

export const createCashClosureSnapshot = (
  orders: CashClosureSnapshotOrder[],
  generatedAt = new Date().toISOString(),
  expenses: OperatingExpense[] = [],
): CashClosureSnapshot => {
  const generatedDate = new Date(generatedAt);
  const businessDayKey = generatedDate.toDateString();
  const snapshotOrders = orders
    .filter((order) => new Date(order.createdAt).toDateString() === businessDayKey)
    .map((order) => ({
      createdAt: order.createdAt,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      deliveryFee: order.deliveryFee ?? 0,
      deliveryMethod: order.deliveryMethod,
      discount: order.discount ?? 0,
      id: order.id,
      items: order.items.map((item) => ({
        price: item.price,
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
      })),
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      status: order.status,
      subtotal: order.subtotal ?? order.total,
      total: order.total,
    }));
  const billableOrders = snapshotOrders.filter((order) => order.status !== 'cancelled');
  const cancelledOrders = snapshotOrders.filter((order) => order.status === 'cancelled');
  const pendingCashOrders = billableOrders.filter(
    (order) => order.paymentMethod === 'Efectivo' && order.status !== 'delivered',
  );
  const paidOrders = billableOrders.filter(
    (order) => order.paymentMethod !== 'Efectivo' || order.status === 'delivered',
  );
  const expenseTotal = sumOperatingExpenses(expenses);

  return {
    generatedAt,
    orders: snapshotOrders,
    summary: {
      billableOrders: billableOrders.length,
      byPayment: (['Efectivo', 'Yape', 'Plin'] as PaymentMethod[]).map((method) => {
        const methodOrders = billableOrders.filter((order) => order.paymentMethod === method);

        return {
          count: methodOrders.length,
          method,
          total: methodOrders.reduce((total, order) => total + order.total, 0),
        };
      }),
      cancelledOrders: cancelledOrders.length,
      expenseTotal,
      netSalesAfterExpenses: billableOrders.reduce((total, order) => total + order.total, 0) - expenseTotal,
      paidOrders: paidOrders.length,
      paidTotal: paidOrders.reduce((total, order) => total + order.total, 0),
      pendingCashOrders: pendingCashOrders.length,
      pendingCashTotal: pendingCashOrders.reduce((total, order) => total + order.total, 0),
      totalOrders: snapshotOrders.length,
      totalSales: billableOrders.reduce((total, order) => total + order.total, 0),
    },
  };
};

export const loadCashClosures = async () => readJsonStorage<CashClosure[]>(CASH_CLOSURES_STORAGE_KEY, []);
export const loadCashShifts = async () => readJsonStorage<CashShift[]>(CASH_SHIFTS_STORAGE_KEY, []);

export const saveCashShifts = async (shifts: CashShift[]) =>
  writeJsonStorage(CASH_SHIFTS_STORAGE_KEY, shifts.slice(0, 120));

export const saveCashClosure = async (closure: CashClosure) => {
  const currentClosures = await loadCashClosures();
  const nextClosures = [
    closure,
    ...currentClosures.filter((currentClosure) => currentClosure.id !== closure.id),
  ].slice(0, 90);

  await writeJsonStorage(CASH_CLOSURES_STORAGE_KEY, nextClosures);

  await syncCashCloseRpc(closure, {
    enqueueOutbox: upsertOutboxEntry,
    isSupabaseConfigured,
    recordSyncEvent: appendSyncEvent,
    rpcFetch: supabaseFetch,
  });

  return closure;
};

export const buildCashClosureFromExpected = ({
  countedByMethod,
  expectedByMethod,
  notes,
}: {
  countedByMethod: Record<PaymentMethod, number>;
  expectedByMethod: Record<PaymentMethod, number>;
  notes?: string;
}) =>
  createCashClosure({
    notes,
    payments: (Object.keys(expectedByMethod) as PaymentMethod[]).map((method) => ({
      countedTotal: countedByMethod[method] ?? 0,
      expectedTotal: expectedByMethod[method] ?? 0,
      method,
    })),
  });
