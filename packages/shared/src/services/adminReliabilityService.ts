import {
  createAdminReliabilitySnapshot,
  type AdminReliabilitySnapshot,
  type AdminReliabilitySnapshotKind,
} from '../utils/adminReliabilityEngine';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_RELIABILITY_SNAPSHOTS_STORAGE_KEY = '@appmayda/admin-reliability-snapshots';

type AdminReliabilitySnapshotRow = {
  created_at?: string | null;
  generated_at: string;
  id: string;
  items: unknown[];
  metadata?: Record<string, unknown> | null;
  snapshot_type: AdminReliabilitySnapshotKind;
  store_id?: string | null;
  summary: Record<string, unknown>;
};

const fromSnapshotRow = (row: AdminReliabilitySnapshotRow): AdminReliabilitySnapshot => ({
  generatedAt: row.generated_at,
  id: row.id,
  items: row.items ?? [],
  kind: row.snapshot_type,
  metadata: row.metadata ?? {},
  storeId: normalizeStoreId(row.store_id),
  summary: row.summary ?? {},
});

const toSnapshotRow = (snapshot: AdminReliabilitySnapshot): AdminReliabilitySnapshotRow => ({
  generated_at: snapshot.generatedAt,
  id: snapshot.id,
  items: snapshot.items,
  metadata: snapshot.metadata,
  snapshot_type: snapshot.kind,
  store_id: normalizeStoreId(snapshot.storeId),
  summary: snapshot.summary,
});

const getSortTime = (snapshot: Pick<AdminReliabilitySnapshot, 'generatedAt'>) =>
  Date.parse(snapshot.generatedAt) || 0;

const sortSnapshots = (snapshots: AdminReliabilitySnapshot[], limit: number) =>
  [...snapshots]
    .sort((first, second) => getSortTime(second) - getSortTime(first) || first.id.localeCompare(second.id))
    .slice(0, limit);

const mergeById = (snapshots: AdminReliabilitySnapshot[]) => {
  const map = new Map<string, AdminReliabilitySnapshot>();

  snapshots.forEach((snapshot) => {
    map.set(snapshot.id, snapshot);
  });

  return [...map.values()];
};

export const loadAdminReliabilitySnapshots = async ({
  kind,
  limit = 160,
}: {
  kind?: AdminReliabilitySnapshotKind;
  limit?: number;
} = {}) => {
  if (isSupabaseConfigured()) {
    try {
      const kindFilter = kind ? `&snapshot_type=eq.${encodeURIComponent(kind)}` : '';
      const rows = await supabaseFetch<AdminReliabilitySnapshotRow[]>(
        `admin_reliability_snapshots?select=*${kindFilter}&order=generated_at.desc&limit=${limit}`,
      );
      const snapshots = rows.map(fromSnapshotRow);
      const existingLocal = await readJsonStorage<AdminReliabilitySnapshot[]>(
        ADMIN_RELIABILITY_SNAPSHOTS_STORAGE_KEY,
        [],
      );

      await writeJsonStorage(
        ADMIN_RELIABILITY_SNAPSHOTS_STORAGE_KEY,
        sortSnapshots(mergeById([...snapshots, ...existingLocal]), 240),
      ).catch(() => undefined);

      return snapshots;
    } catch {
      // Local reliability snapshots keep support/debug panels useful offline.
    }
  }

  const localSnapshots = await readJsonStorage<AdminReliabilitySnapshot[]>(
    ADMIN_RELIABILITY_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const filteredSnapshots = kind
    ? localSnapshots.filter((snapshot) => snapshot.kind === kind)
    : localSnapshots;

  return sortSnapshots(filteredSnapshots, limit);
};

export const saveAdminReliabilitySnapshot = async (snapshot: AdminReliabilitySnapshot) => {
  const normalizedSnapshot: AdminReliabilitySnapshot = {
    ...snapshot,
    storeId: normalizeStoreId(snapshot.storeId),
  };
  const localSnapshots = await readJsonStorage<AdminReliabilitySnapshot[]>(
    ADMIN_RELIABILITY_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const nextSnapshots = sortSnapshots(mergeById([normalizedSnapshot, ...localSnapshots]), 240);

  await writeJsonStorage(ADMIN_RELIABILITY_SNAPSHOTS_STORAGE_KEY, nextSnapshots);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_admin_reliability_snapshot', {
      method: 'POST',
      body: {
        snapshot_input: toSnapshotRow(normalizedSnapshot),
      },
    }).catch(() => undefined);
  }

  return normalizedSnapshot;
};

export const createAndSaveAdminReliabilitySnapshot = async ({
  kind,
  metadata,
  report,
  storeId,
}: {
  kind: AdminReliabilitySnapshotKind;
  metadata?: Record<string, unknown>;
  report: Parameters<typeof createAdminReliabilitySnapshot>[0]['report'];
  storeId?: string;
}) => saveAdminReliabilitySnapshot(createAdminReliabilitySnapshot({
  kind,
  metadata,
  report,
  storeId,
}));
