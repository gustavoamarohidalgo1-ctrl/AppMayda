import type { ReportSnapshot } from '../utils/reportSnapshots';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';

export type AdminDashboardSummary = {
  activeOrders: number;
  activeProducts: number;
  generatedAt: string;
  latestSnapshot?: ReportSnapshot;
  lowStockCount: number;
  ordersToday: number;
  salesMonth: number;
  salesToday: number;
  salesWeek: number;
  source: 'rpc';
  storeId: string;
};

export type AdminFinanceSummary = {
  cashCountedTotal: number;
  cashDifferenceTotal: number;
  cashExpectedTotal: number;
  expenseTotal: number;
  generatedAt: string;
  monthEnd: string;
  monthStart: string;
  orderCount: number;
  purchaseTotal: number;
  salesTotal: number;
  source: 'rpc';
  storeId: string;
};

type SupabaseReportSnapshotRow = {
  generated_at: string;
  id: string;
  metrics: ReportSnapshot['metrics'];
  period: ReportSnapshot['period'];
  period_end: string;
  period_start: string;
  source_counts: ReportSnapshot['sourceCounts'];
  store_id?: string | null;
};

type AdminDashboardSummaryRpcResponse = Omit<AdminDashboardSummary, 'generatedAt' | 'latestSnapshot' | 'source'> & {
  generatedAt?: string;
  generated_at?: string;
  latestSnapshot?: SupabaseReportSnapshotRow | null;
  latest_snapshot?: SupabaseReportSnapshotRow | null;
};

type AdminFinanceSummaryRpcResponse = Omit<AdminFinanceSummary, 'generatedAt' | 'monthEnd' | 'monthStart' | 'source'> & {
  generatedAt?: string;
  generated_at?: string;
  monthEnd?: string;
  monthStart?: string;
  month_end?: string;
  month_start?: string;
};

const fromRpcSnapshot = (snapshot?: SupabaseReportSnapshotRow | null): ReportSnapshot | undefined =>
  snapshot
    ? {
        generatedAt: snapshot.generated_at,
        id: snapshot.id,
        metrics: snapshot.metrics,
        period: snapshot.period,
        periodEnd: snapshot.period_end,
        periodStart: snapshot.period_start,
        sourceCounts: snapshot.source_counts,
        storeId: normalizeStoreId(snapshot.store_id),
      }
    : undefined;

export const loadAdminDashboardSummary = async ({
  storeId,
}: {
  storeId?: string;
} = {}): Promise<AdminDashboardSummary | null> => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const summary = await supabaseFetch<AdminDashboardSummaryRpcResponse>('rpc/get_admin_dashboard_summary', {
    method: 'POST',
    body: {
      store_id_input: storeId ?? null,
    },
  });

  return {
    activeOrders: Number(summary.activeOrders ?? 0),
    activeProducts: Number(summary.activeProducts ?? 0),
    generatedAt: summary.generatedAt ?? summary.generated_at ?? new Date().toISOString(),
    latestSnapshot: fromRpcSnapshot(summary.latestSnapshot ?? summary.latest_snapshot),
    lowStockCount: Number(summary.lowStockCount ?? 0),
    ordersToday: Number(summary.ordersToday ?? 0),
    salesMonth: Number(summary.salesMonth ?? 0),
    salesToday: Number(summary.salesToday ?? 0),
    salesWeek: Number(summary.salesWeek ?? 0),
    source: 'rpc',
    storeId: normalizeStoreId(summary.storeId),
  };
};

export const loadFinanceSummary = async ({
  month,
  storeId,
}: {
  month?: string;
  storeId?: string;
} = {}): Promise<AdminFinanceSummary | null> => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const summary = await supabaseFetch<AdminFinanceSummaryRpcResponse>('rpc/get_finance_summary', {
    method: 'POST',
    body: {
      month_input: month ?? new Date().toISOString().slice(0, 10),
      store_id_input: storeId ?? null,
    },
  });

  return {
    cashCountedTotal: Number(summary.cashCountedTotal ?? 0),
    cashDifferenceTotal: Number(summary.cashDifferenceTotal ?? 0),
    cashExpectedTotal: Number(summary.cashExpectedTotal ?? 0),
    expenseTotal: Number(summary.expenseTotal ?? 0),
    generatedAt: summary.generatedAt ?? summary.generated_at ?? new Date().toISOString(),
    monthEnd: summary.monthEnd ?? summary.month_end ?? month ?? new Date().toISOString().slice(0, 10),
    monthStart: summary.monthStart ?? summary.month_start ?? month ?? new Date().toISOString().slice(0, 10),
    orderCount: Number(summary.orderCount ?? 0),
    purchaseTotal: Number(summary.purchaseTotal ?? 0),
    salesTotal: Number(summary.salesTotal ?? 0),
    source: 'rpc',
    storeId: normalizeStoreId(summary.storeId),
  };
};
