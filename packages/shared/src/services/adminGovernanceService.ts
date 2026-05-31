import {
  createAdminGovernanceSnapshot,
  type AdminGovernanceSnapshot,
  type AdminGovernanceSnapshotKind,
} from '../utils/adminGovernanceEngine';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_GOVERNANCE_SNAPSHOTS_STORAGE_KEY = '@appmayda/admin-governance-snapshots';

type AdminGovernanceSnapshotRow = {
  created_at?: string | null;
  generated_at: string;
  id: string;
  items: unknown[];
  metadata?: Record<string, unknown> | null;
  snapshot_type: AdminGovernanceSnapshotKind;
  store_id?: string | null;
  summary: Record<string, unknown>;
};

const fromSnapshotRow = (row: AdminGovernanceSnapshotRow): AdminGovernanceSnapshot => ({
  generatedAt: row.generated_at,
  id: row.id,
  items: row.items ?? [],
  kind: row.snapshot_type,
  metadata: row.metadata ?? {},
  storeId: normalizeStoreId(row.store_id),
  summary: row.summary ?? {},
});

const toSnapshotRow = (snapshot: AdminGovernanceSnapshot): AdminGovernanceSnapshotRow => ({
  generated_at: snapshot.generatedAt,
  id: snapshot.id,
  items: snapshot.items,
  metadata: snapshot.metadata,
  snapshot_type: snapshot.kind,
  store_id: normalizeStoreId(snapshot.storeId),
  summary: snapshot.summary,
});

const getSortTime = (snapshot: Pick<AdminGovernanceSnapshot, 'generatedAt'>) =>
  Date.parse(snapshot.generatedAt) || 0;

const sortSnapshots = (snapshots: AdminGovernanceSnapshot[], limit: number) =>
  [...snapshots]
    .sort((first, second) => getSortTime(second) - getSortTime(first) || first.id.localeCompare(second.id))
    .slice(0, limit);

const mergeById = (snapshots: AdminGovernanceSnapshot[]) => {
  const map = new Map<string, AdminGovernanceSnapshot>();

  snapshots.forEach((snapshot) => {
    map.set(snapshot.id, snapshot);
  });

  return [...map.values()];
};

export const loadAdminGovernanceSnapshots = async ({
  kind,
  limit = 160,
}: {
  kind?: AdminGovernanceSnapshotKind;
  limit?: number;
} = {}) => {
  if (isSupabaseConfigured()) {
    try {
      const kindFilter = kind ? `&snapshot_type=eq.${encodeURIComponent(kind)}` : '';
      const rows = await supabaseFetch<AdminGovernanceSnapshotRow[]>(
        `admin_governance_snapshots?select=*${kindFilter}&order=generated_at.desc&limit=${limit}`,
      );
      const snapshots = rows.map(fromSnapshotRow);
      const existingLocal = await readJsonStorage<AdminGovernanceSnapshot[]>(
        ADMIN_GOVERNANCE_SNAPSHOTS_STORAGE_KEY,
        [],
      );

      await writeJsonStorage(
        ADMIN_GOVERNANCE_SNAPSHOTS_STORAGE_KEY,
        sortSnapshots(mergeById([...snapshots, ...existingLocal]), 240),
      ).catch(() => undefined);

      return snapshots;
    } catch {
      // Local governance snapshots keep owner controls useful while Supabase catches up.
    }
  }

  const localSnapshots = await readJsonStorage<AdminGovernanceSnapshot[]>(
    ADMIN_GOVERNANCE_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const filteredSnapshots = kind
    ? localSnapshots.filter((snapshot) => snapshot.kind === kind)
    : localSnapshots;

  return sortSnapshots(filteredSnapshots, limit);
};

export const saveAdminGovernanceSnapshot = async (snapshot: AdminGovernanceSnapshot) => {
  const normalizedSnapshot: AdminGovernanceSnapshot = {
    ...snapshot,
    storeId: normalizeStoreId(snapshot.storeId),
  };
  const localSnapshots = await readJsonStorage<AdminGovernanceSnapshot[]>(
    ADMIN_GOVERNANCE_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const nextSnapshots = sortSnapshots(mergeById([normalizedSnapshot, ...localSnapshots]), 240);

  await writeJsonStorage(ADMIN_GOVERNANCE_SNAPSHOTS_STORAGE_KEY, nextSnapshots);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_admin_governance_snapshot', {
      method: 'POST',
      body: {
        snapshot_input: toSnapshotRow(normalizedSnapshot),
      },
    }).catch(() => undefined);
  }

  return normalizedSnapshot;
};

export const createAndSaveAdminGovernanceSnapshot = async ({
  kind,
  metadata,
  report,
  storeId,
}: {
  kind: AdminGovernanceSnapshotKind;
  metadata?: Record<string, unknown>;
  report: Parameters<typeof createAdminGovernanceSnapshot>[0]['report'];
  storeId?: string;
}) => saveAdminGovernanceSnapshot(createAdminGovernanceSnapshot({
  kind,
  metadata,
  report,
  storeId,
}));
