import { normalizeStoreId } from '../utils/multiStore';
import {
  createOwnerCopilotSnapshot,
  type OwnerCopilotSnapshot,
  type OwnerCopilotSnapshotKind,
} from '../utils/ownerCopilotEngine';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const OWNER_COPILOT_SNAPSHOTS_STORAGE_KEY = '@appmayda/owner-copilot-snapshots';

type OwnerCopilotSnapshotRow = {
  created_at?: string | null;
  generated_at: string;
  id: string;
  items: unknown[];
  metadata?: Record<string, unknown> | null;
  snapshot_type: OwnerCopilotSnapshotKind;
  store_id?: string | null;
  summary: Record<string, unknown>;
};

const fromSnapshotRow = (row: OwnerCopilotSnapshotRow): OwnerCopilotSnapshot => ({
  generatedAt: row.generated_at,
  id: row.id,
  items: row.items ?? [],
  kind: row.snapshot_type,
  metadata: row.metadata ?? {},
  storeId: normalizeStoreId(row.store_id),
  summary: row.summary ?? {},
});

const toSnapshotRow = (snapshot: OwnerCopilotSnapshot): OwnerCopilotSnapshotRow => ({
  generated_at: snapshot.generatedAt,
  id: snapshot.id,
  items: snapshot.items,
  metadata: snapshot.metadata,
  snapshot_type: snapshot.kind,
  store_id: normalizeStoreId(snapshot.storeId),
  summary: snapshot.summary,
});

const getSortTime = (snapshot: Pick<OwnerCopilotSnapshot, 'generatedAt'>) =>
  Date.parse(snapshot.generatedAt) || 0;

const sortSnapshots = (snapshots: OwnerCopilotSnapshot[], limit: number) =>
  [...snapshots]
    .sort((first, second) => getSortTime(second) - getSortTime(first) || first.id.localeCompare(second.id))
    .slice(0, limit);

const mergeById = (snapshots: OwnerCopilotSnapshot[]) => {
  const map = new Map<string, OwnerCopilotSnapshot>();

  snapshots.forEach((snapshot) => {
    map.set(snapshot.id, snapshot);
  });

  return [...map.values()];
};

export const loadOwnerCopilotSnapshots = async ({
  kind,
  limit = 160,
}: {
  kind?: OwnerCopilotSnapshotKind;
  limit?: number;
} = {}) => {
  if (isSupabaseConfigured()) {
    try {
      const kindFilter = kind ? `&snapshot_type=eq.${encodeURIComponent(kind)}` : '';
      const rows = await supabaseFetch<OwnerCopilotSnapshotRow[]>(
        `owner_copilot_snapshots?select=*${kindFilter}&order=generated_at.desc&limit=${limit}`,
      );
      const snapshots = rows.map(fromSnapshotRow);
      const existingLocal = await readJsonStorage<OwnerCopilotSnapshot[]>(
        OWNER_COPILOT_SNAPSHOTS_STORAGE_KEY,
        [],
      );

      await writeJsonStorage(
        OWNER_COPILOT_SNAPSHOTS_STORAGE_KEY,
        sortSnapshots(mergeById([...snapshots, ...existingLocal]), 240),
      ).catch(() => undefined);

      return snapshots;
    } catch {
      // Local snapshots keep the owner copilot useful while Supabase catches up.
    }
  }

  const localSnapshots = await readJsonStorage<OwnerCopilotSnapshot[]>(
    OWNER_COPILOT_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const filteredSnapshots = kind
    ? localSnapshots.filter((snapshot) => snapshot.kind === kind)
    : localSnapshots;

  return sortSnapshots(filteredSnapshots, limit);
};

export const saveOwnerCopilotSnapshot = async (snapshot: OwnerCopilotSnapshot) => {
  const normalizedSnapshot: OwnerCopilotSnapshot = {
    ...snapshot,
    storeId: normalizeStoreId(snapshot.storeId),
  };
  const localSnapshots = await readJsonStorage<OwnerCopilotSnapshot[]>(
    OWNER_COPILOT_SNAPSHOTS_STORAGE_KEY,
    [],
  );
  const nextSnapshots = sortSnapshots(mergeById([normalizedSnapshot, ...localSnapshots]), 240);

  await writeJsonStorage(OWNER_COPILOT_SNAPSHOTS_STORAGE_KEY, nextSnapshots);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_owner_copilot_snapshot', {
      method: 'POST',
      body: {
        snapshot_input: toSnapshotRow(normalizedSnapshot),
      },
    }).catch(() => undefined);
  }

  return normalizedSnapshot;
};

export const createAndSaveOwnerCopilotSnapshot = async ({
  kind,
  metadata,
  report,
  storeId,
}: {
  kind: OwnerCopilotSnapshotKind;
  metadata?: Record<string, unknown>;
  report: Parameters<typeof createOwnerCopilotSnapshot>[0]['report'];
  storeId?: string;
}) => saveOwnerCopilotSnapshot(createOwnerCopilotSnapshot({
  kind,
  metadata,
  report,
  storeId,
}));
