import { normalizeStoreId } from '../utils/multiStore';
import {
  createAdminOptimizationSnapshot,
  type AdminOptimizationSnapshot,
  type AdminOptimizationSnapshotKind,
} from '../utils/adminOptimizationEngine';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_OPTIMIZATION_SNAPSHOTS_STORAGE_KEY = '@appmayda/admin-optimization-snapshots';

type AdminOptimizationSnapshotRow = {
  created_at?: string | null;
  generated_at: string;
  id: string;
  lines: unknown[];
  metadata?: Record<string, unknown> | null;
  snapshot_type: AdminOptimizationSnapshotKind;
  store_id?: string | null;
  summary: Record<string, unknown>;
};

const fromSnapshotRow = (row: AdminOptimizationSnapshotRow): AdminOptimizationSnapshot => ({
  generatedAt: row.generated_at,
  id: row.id,
  kind: row.snapshot_type,
  lines: row.lines ?? [],
  metadata: row.metadata ?? {},
  storeId: normalizeStoreId(row.store_id),
  summary: row.summary ?? {},
});

const toSnapshotRow = (snapshot: AdminOptimizationSnapshot): AdminOptimizationSnapshotRow => ({
  generated_at: snapshot.generatedAt,
  id: snapshot.id,
  lines: snapshot.lines,
  metadata: snapshot.metadata,
  snapshot_type: snapshot.kind,
  store_id: normalizeStoreId(snapshot.storeId),
  summary: snapshot.summary,
});

const getSortTime = (snapshot: Pick<AdminOptimizationSnapshot, 'generatedAt'>) =>
  Date.parse(snapshot.generatedAt) || 0;

const sortSnapshots = (snapshots: AdminOptimizationSnapshot[], limit: number) =>
  [...snapshots]
    .sort((first, second) => getSortTime(second) - getSortTime(first) || first.id.localeCompare(second.id))
    .slice(0, limit);

const mergeById = (snapshots: AdminOptimizationSnapshot[]) => {
  const map = new Map<string, AdminOptimizationSnapshot>();

  snapshots.forEach((snapshot) => {
    map.set(snapshot.id, snapshot);
  });

  return [...map.values()];
};

export const loadAdminOptimizationSnapshots = async ({
  kind,
  limit = 160,
}: {
  kind?: AdminOptimizationSnapshotKind;
  limit?: number;
} = {}) => {
  if (isSupabaseConfigured()) {
    try {
      const kindFilter = kind ? `&snapshot_type=eq.${encodeURIComponent(kind)}` : '';
      const rows = await supabaseFetch<AdminOptimizationSnapshotRow[]>(
        `admin_optimization_snapshots?select=*${kindFilter}&order=generated_at.desc&limit=${limit}`,
      );
      const snapshots = rows.map(fromSnapshotRow);
      const existingLocal = await readJsonStorage<AdminOptimizationSnapshot[]>(
        ADMIN_OPTIMIZATION_SNAPSHOTS_STORAGE_KEY,
        [],
      );

      await writeJsonStorage(
        ADMIN_OPTIMIZATION_SNAPSHOTS_STORAGE_KEY,
        sortSnapshots(mergeById([...snapshots, ...existingLocal]), 240),
      ).catch(() => undefined);

      return snapshots;
    } catch {
      // Local snapshots keep optimization panels useful while the migration reaches Supabase.
    }
  }

  const localSnapshots = await readJsonStorage<AdminOptimizationSnapshot[]>(
    ADMIN_OPTIMIZATION_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const filteredSnapshots = kind
    ? localSnapshots.filter((snapshot) => snapshot.kind === kind)
    : localSnapshots;

  return sortSnapshots(filteredSnapshots, limit);
};

export const saveAdminOptimizationSnapshot = async (snapshot: AdminOptimizationSnapshot) => {
  const normalizedSnapshot: AdminOptimizationSnapshot = {
    ...snapshot,
    storeId: normalizeStoreId(snapshot.storeId),
  };
  const localSnapshots = await readJsonStorage<AdminOptimizationSnapshot[]>(
    ADMIN_OPTIMIZATION_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const nextSnapshots = sortSnapshots(mergeById([normalizedSnapshot, ...localSnapshots]), 240);

  await writeJsonStorage(ADMIN_OPTIMIZATION_SNAPSHOTS_STORAGE_KEY, nextSnapshots);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_admin_optimization_snapshot', {
      method: 'POST',
      body: {
        snapshot_input: toSnapshotRow(normalizedSnapshot),
      },
    }).catch(() => undefined);
  }

  return normalizedSnapshot;
};

export const createAndSaveAdminOptimizationSnapshot = async ({
  kind,
  metadata,
  report,
  storeId,
}: {
  kind: AdminOptimizationSnapshotKind;
  metadata?: Record<string, unknown>;
  report: Parameters<typeof createAdminOptimizationSnapshot>[0]['report'];
  storeId?: string;
}) => saveAdminOptimizationSnapshot(createAdminOptimizationSnapshot({
  kind,
  metadata,
  report,
  storeId,
}));
