import type { AdminOrder, AdminOrderPaymentHistoryEvent } from './adminOrderService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import {
  buildDigitalPaymentLedgerEntries,
  reconcileDigitalPaymentLedger,
  type DigitalPaymentLedgerAuditEvent,
  type DigitalPaymentLedgerEntry,
  type DigitalPaymentLedgerIssue,
  type DigitalPaymentLedgerStatus,
} from '../utils/digitalPaymentLedger';
import { normalizeStoreId } from '../utils/multiStore';

const DIGITAL_PAYMENT_LEDGER_STORAGE_KEY = '@appmayda/digital-payment-ledger';

type SupabaseDigitalPaymentLedgerRow = {
  audit_trail?: DigitalPaymentLedgerAuditEvent[] | null;
  expected_amount: number;
  id: string;
  issues?: DigitalPaymentLedgerIssue[] | null;
  method: DigitalPaymentLedgerEntry['method'];
  operation_number?: string | null;
  order_id: string;
  proof_path?: string | null;
  received_amount: number;
  reconciliation_day: string;
  refund_amount?: number | null;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  status: DigitalPaymentLedgerStatus;
  store_id?: string | null;
  submitted_at?: string | null;
};

const fromSupabaseLedgerRow = (row: SupabaseDigitalPaymentLedgerRow): DigitalPaymentLedgerEntry => ({
  auditTrail: Array.isArray(row.audit_trail) ? row.audit_trail : [],
  expectedAmount: Number(row.expected_amount),
  id: row.id,
  issues: Array.isArray(row.issues) ? row.issues : [],
  method: row.method,
  operationNumber: row.operation_number ?? undefined,
  orderId: row.order_id,
  proofPath: row.proof_path ?? undefined,
  receivedAmount: Number(row.received_amount),
  reconciliationDay: row.reconciliation_day,
  refundAmount: Number(row.refund_amount ?? 0),
  reviewedAt: row.reviewed_at ?? undefined,
  reviewedBy: row.reviewed_by ?? undefined,
  status: row.status,
  storeId: normalizeStoreId(row.store_id),
  submittedAt: row.submitted_at ?? undefined,
});

const toSupabaseLedgerRow = (entry: DigitalPaymentLedgerEntry): SupabaseDigitalPaymentLedgerRow => ({
  audit_trail: entry.auditTrail,
  expected_amount: entry.expectedAmount,
  id: entry.id,
  issues: entry.issues,
  method: entry.method,
  operation_number: entry.operationNumber ?? null,
  order_id: entry.orderId,
  proof_path: entry.proofPath ?? null,
  received_amount: entry.receivedAmount,
  reconciliation_day: entry.reconciliationDay,
  refund_amount: entry.refundAmount,
  reviewed_at: entry.reviewedAt ?? null,
  reviewed_by: entry.reviewedBy ?? null,
  status: entry.status,
  store_id: normalizeStoreId(entry.storeId),
  submitted_at: entry.submittedAt ?? null,
});

export const loadDigitalPaymentLedgerEntries = async ({
  history,
  orders = [],
}: {
  history?: AdminOrderPaymentHistoryEvent[];
  orders?: AdminOrder[];
} = {}) => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseDigitalPaymentLedgerRow[]>(
        'digital_payment_ledger?select=*&order=reconciliation_day.desc&limit=500',
      );
      const remoteEntries = rows.map(fromSupabaseLedgerRow);
      await writeJsonStorage(DIGITAL_PAYMENT_LEDGER_STORAGE_KEY, remoteEntries).catch(() => undefined);
      return remoteEntries;
    } catch {
      // Local ledger keeps payment review usable while the migration is being applied.
    }
  }

  const storedEntries = await readJsonStorage<DigitalPaymentLedgerEntry[] | null>(
    DIGITAL_PAYMENT_LEDGER_STORAGE_KEY,
    null,
  );

  if (storedEntries) {
    return storedEntries;
  }

  return buildDigitalPaymentLedgerEntries(orders, { history });
};

export const saveDigitalPaymentLedgerEntries = async (entries: DigitalPaymentLedgerEntry[]) => {
  await writeJsonStorage(DIGITAL_PAYMENT_LEDGER_STORAGE_KEY, entries.slice(0, 500));

  if (!isSupabaseConfigured()) {
    return entries;
  }

  await supabaseFetch<SupabaseDigitalPaymentLedgerRow[]>('digital_payment_ledger?on_conflict=id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: entries.map(toSupabaseLedgerRow),
  }).catch(() => undefined);

  return entries;
};

export const saveDigitalPaymentLedgerEntry = async (entry: DigitalPaymentLedgerEntry) => {
  const currentEntries = await loadDigitalPaymentLedgerEntries();
  const nextEntries = [
    entry,
    ...currentEntries.filter((currentEntry) => currentEntry.id !== entry.id),
  ].slice(0, 500);

  await saveDigitalPaymentLedgerEntries(nextEntries);
  return entry;
};

export const loadDigitalPaymentLedgerReport = async ({
  history,
  orders,
}: {
  history?: AdminOrderPaymentHistoryEvent[];
  orders: AdminOrder[];
}) => {
  const entries = await loadDigitalPaymentLedgerEntries({ history, orders });
  const report = reconcileDigitalPaymentLedger(orders, { history });
  const mergedEntriesByOrderId = {
    ...report.entriesByOrderId,
    ...entries.reduce<Record<string, DigitalPaymentLedgerEntry>>((indexedEntries, entry) => {
      indexedEntries[entry.orderId] = entry;
      return indexedEntries;
    }, {}),
  };
  const mergedEntries = Object.values(mergedEntriesByOrderId);

  return reconcileDigitalPaymentLedger(orders, {
    history,
    receivedAmountsByOrderId: mergedEntries.reduce<Record<string, number>>((amounts, entry) => {
      amounts[entry.orderId] = entry.receivedAmount;
      return amounts;
    }, {}),
    refundAmountsByOrderId: mergedEntries.reduce<Record<string, number>>((amounts, entry) => {
      amounts[entry.orderId] = entry.refundAmount;
      return amounts;
    }, {}),
  });
};
