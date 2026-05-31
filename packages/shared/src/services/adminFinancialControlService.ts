import {
  createAdminFinancialControlSnapshot,
  type AdminFinancialControlSnapshot,
  type AdminFinancialControlSnapshotKind,
} from '../utils/adminFinancialControlEngine';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_FINANCIAL_CONTROL_SNAPSHOTS_STORAGE_KEY = '@appmayda/admin-financial-control-snapshots';

type AdminFinancialControlSnapshotRow = {
  created_at?: string | null;
  generated_at: string;
  id: string;
  lines: unknown[];
  metadata?: Record<string, unknown> | null;
  snapshot_type: AdminFinancialControlSnapshotKind;
  store_id?: string | null;
  summary: Record<string, unknown>;
};

const fromSnapshotRow = (row: AdminFinancialControlSnapshotRow): AdminFinancialControlSnapshot => ({
  generatedAt: row.generated_at,
  id: row.id,
  kind: row.snapshot_type,
  lines: row.lines ?? [],
  metadata: row.metadata ?? {},
  storeId: normalizeStoreId(row.store_id),
  summary: row.summary ?? {},
});

const toSnapshotRow = (snapshot: AdminFinancialControlSnapshot): AdminFinancialControlSnapshotRow => ({
  generated_at: snapshot.generatedAt,
  id: snapshot.id,
  lines: snapshot.lines,
  metadata: snapshot.metadata,
  snapshot_type: snapshot.kind,
  store_id: normalizeStoreId(snapshot.storeId),
  summary: snapshot.summary,
});

const getSortTime = (snapshot: Pick<AdminFinancialControlSnapshot, 'generatedAt'>) =>
  Date.parse(snapshot.generatedAt) || 0;

const sortSnapshots = (snapshots: AdminFinancialControlSnapshot[], limit: number) =>
  [...snapshots]
    .sort((first, second) => getSortTime(second) - getSortTime(first) || first.id.localeCompare(second.id))
    .slice(0, limit);

const mergeById = (snapshots: AdminFinancialControlSnapshot[]) => {
  const map = new Map<string, AdminFinancialControlSnapshot>();

  snapshots.forEach((snapshot) => {
    map.set(snapshot.id, snapshot);
  });

  return [...map.values()];
};

export const loadAdminFinancialControlSnapshots = async ({
  kind,
  limit = 160,
}: {
  kind?: AdminFinancialControlSnapshotKind;
  limit?: number;
} = {}) => {
  if (isSupabaseConfigured()) {
    try {
      const kindFilter = kind ? `&snapshot_type=eq.${encodeURIComponent(kind)}` : '';
      const rows = await supabaseFetch<AdminFinancialControlSnapshotRow[]>(
        `admin_financial_control_snapshots?select=*${kindFilter}&order=generated_at.desc&limit=${limit}`,
      );
      const snapshots = rows.map(fromSnapshotRow);
      const existingLocal = await readJsonStorage<AdminFinancialControlSnapshot[]>(
        ADMIN_FINANCIAL_CONTROL_SNAPSHOTS_STORAGE_KEY,
        [],
      );

      await writeJsonStorage(
        ADMIN_FINANCIAL_CONTROL_SNAPSHOTS_STORAGE_KEY,
        sortSnapshots(mergeById([...snapshots, ...existingLocal]), 240),
      ).catch(() => undefined);

      return snapshots;
    } catch {
      // Local financial control snapshots keep owner views useful while Supabase catches up.
    }
  }

  const localSnapshots = await readJsonStorage<AdminFinancialControlSnapshot[]>(
    ADMIN_FINANCIAL_CONTROL_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const filteredSnapshots = kind
    ? localSnapshots.filter((snapshot) => snapshot.kind === kind)
    : localSnapshots;

  return sortSnapshots(filteredSnapshots, limit);
};

export const saveAdminFinancialControlSnapshot = async (snapshot: AdminFinancialControlSnapshot) => {
  const normalizedSnapshot: AdminFinancialControlSnapshot = {
    ...snapshot,
    storeId: normalizeStoreId(snapshot.storeId),
  };
  const localSnapshots = await readJsonStorage<AdminFinancialControlSnapshot[]>(
    ADMIN_FINANCIAL_CONTROL_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const nextSnapshots = sortSnapshots(mergeById([normalizedSnapshot, ...localSnapshots]), 240);

  await writeJsonStorage(ADMIN_FINANCIAL_CONTROL_SNAPSHOTS_STORAGE_KEY, nextSnapshots);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_admin_financial_control_snapshot', {
      method: 'POST',
      body: {
        snapshot_input: toSnapshotRow(normalizedSnapshot),
      },
    }).catch(() => undefined);
  }

  return normalizedSnapshot;
};

export const createAndSaveAdminFinancialControlSnapshot = async ({
  kind,
  metadata,
  report,
  storeId,
}: {
  kind: AdminFinancialControlSnapshotKind;
  metadata?: Record<string, unknown>;
  report: Parameters<typeof createAdminFinancialControlSnapshot>[0]['report'];
  storeId?: string;
}) => saveAdminFinancialControlSnapshot(createAdminFinancialControlSnapshot({
  kind,
  metadata,
  report,
  storeId,
}));
