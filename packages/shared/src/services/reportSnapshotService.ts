import {
  createReportSnapshot,
  type ReportSnapshot,
  type ReportSnapshotPeriod,
} from '../utils/reportSnapshots';
import type { AdminOrder } from './adminOrderService';
import type { CashClosure } from './cashCloseService';
import type { Product } from '../types/shop';
import type { OrderClaim } from '../utils/orderClaims';
import type { PurchaseEntry } from '../utils/purchasePlanning';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const REPORT_SNAPSHOTS_STORAGE_KEY = '@appmayda/report-snapshots';

type SupabaseReportSnapshotRow = {
  generated_at: string;
  id: string;
  metrics: ReportSnapshot['metrics'];
  period: ReportSnapshotPeriod;
  period_end: string;
  period_start: string;
  source_counts: ReportSnapshot['sourceCounts'];
  store_id?: string | null;
};

const fromSupabaseSnapshotRow = (row: SupabaseReportSnapshotRow): ReportSnapshot => ({
  generatedAt: row.generated_at,
  id: row.id,
  metrics: row.metrics,
  period: row.period,
  periodEnd: row.period_end,
  periodStart: row.period_start,
  sourceCounts: row.source_counts,
  storeId: normalizeStoreId(row.store_id),
});

const toSupabaseSnapshotRow = (snapshot: ReportSnapshot): SupabaseReportSnapshotRow => ({
  generated_at: snapshot.generatedAt,
  id: snapshot.id,
  metrics: snapshot.metrics,
  period: snapshot.period,
  period_end: snapshot.periodEnd,
  period_start: snapshot.periodStart,
  source_counts: snapshot.sourceCounts,
  store_id: normalizeStoreId(snapshot.storeId),
});

export const loadReportSnapshots = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseReportSnapshotRow[]>(
        'report_snapshots?select=*&order=generated_at.desc&limit=180',
      );
      const snapshots = rows.map(fromSupabaseSnapshotRow);
      await writeJsonStorage(REPORT_SNAPSHOTS_STORAGE_KEY, snapshots).catch(() => undefined);
      return snapshots;
    } catch {
      // Local snapshots keep reports usable while Supabase migrations are being applied.
    }
  }

  return readJsonStorage<ReportSnapshot[]>(REPORT_SNAPSHOTS_STORAGE_KEY, []);
};

export const saveReportSnapshots = async (snapshots: ReportSnapshot[]) => {
  await writeJsonStorage(REPORT_SNAPSHOTS_STORAGE_KEY, snapshots.slice(0, 180));
};

export const saveReportSnapshot = async (snapshot: ReportSnapshot) => {
  const currentSnapshots = await loadReportSnapshots();
  const nextSnapshots = [
    snapshot,
    ...currentSnapshots.filter((currentSnapshot) => currentSnapshot.id !== snapshot.id),
  ].slice(0, 180);

  await saveReportSnapshots(nextSnapshots);

  if (isSupabaseConfigured()) {
    await supabaseFetch('report_snapshots?on_conflict=id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: toSupabaseSnapshotRow(snapshot),
    }).catch(() => undefined);
  }

  return snapshot;
};

export const createAndSaveReportSnapshot = async ({
  cashClosures,
  claims,
  generatedAt,
  orders,
  period = 'daily',
  products,
  purchases,
  storeId,
}: {
  cashClosures?: CashClosure[];
  claims?: OrderClaim[];
  generatedAt?: string;
  orders?: AdminOrder[];
  period?: ReportSnapshotPeriod;
  products?: Product[];
  purchases?: PurchaseEntry[];
  storeId?: string;
}) =>
  saveReportSnapshot(createReportSnapshot({
    cashClosures,
    claims,
    generatedAt,
    orders,
    period,
    products,
    purchases,
    storeId,
  }));

export const runAdminReportSnapshotJob = async ({
  generatedAt,
  period = 'daily',
  storeId,
}: {
  generatedAt?: string;
  period?: ReportSnapshotPeriod;
  storeId?: string;
} = {}) => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const response = await supabaseFetch<SupabaseReportSnapshotRow | SupabaseReportSnapshotRow[]>('rpc/run_admin_report_snapshot_job', {
    method: 'POST',
    body: {
      generated_at_input: generatedAt ?? new Date().toISOString(),
      period_input: period,
      store_id_input: storeId ?? null,
    },
  });
  const row = Array.isArray(response) ? response[0] : response;

  if (!row) {
    return null;
  }

  const snapshot = fromSupabaseSnapshotRow(row);
  const currentSnapshots = await readJsonStorage<ReportSnapshot[]>(REPORT_SNAPSHOTS_STORAGE_KEY, []);
  const nextSnapshots = [
    snapshot,
    ...currentSnapshots.filter((currentSnapshot) => currentSnapshot.id !== snapshot.id),
  ].slice(0, 180);

  await saveReportSnapshots(nextSnapshots);
  return snapshot;
};
