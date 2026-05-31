import {
  createAdminRecordLockId,
  findActiveRecordLock,
  isRecordLockedByOther,
  type AdminPresence,
  type AdminRecordLock,
  type AdminRecordLockEntityType,
} from '../utils/adminPresence';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_PRESENCE_STORAGE_KEY = '@appmayda/admin-presence';
const ADMIN_RECORD_LOCKS_STORAGE_KEY = '@appmayda/admin-record-locks';

type SupabaseAdminPresenceRow = {
  active_tab: AdminPresence['activeTab'];
  admin_email: string;
  admin_name?: string | null;
  device_id?: string | null;
  id: string;
  last_seen_at: string;
  role?: AdminPresence['role'] | null;
  session_id?: string | null;
  status: AdminPresence['status'];
  store_id?: string | null;
};

type SupabaseAdminRecordLockRow = {
  acquired_at: string;
  admin_email: string;
  admin_name?: string | null;
  device_id?: string | null;
  entity_id: string;
  entity_label?: string | null;
  entity_type: AdminRecordLockEntityType;
  expires_at: string;
  id: string;
  session_id?: string | null;
  store_id?: string | null;
  updated_at: string;
};

const fromSupabasePresenceRow = (row: SupabaseAdminPresenceRow): AdminPresence => ({
  activeTab: row.active_tab,
  adminEmail: row.admin_email,
  adminName: row.admin_name ?? undefined,
  deviceId: row.device_id ?? undefined,
  id: row.id,
  lastSeenAt: row.last_seen_at,
  role: row.role ?? undefined,
  sessionId: row.session_id ?? undefined,
  status: row.status,
  storeId: normalizeStoreId(row.store_id),
});

const toSupabasePresenceRow = (presence: AdminPresence): SupabaseAdminPresenceRow => ({
  active_tab: presence.activeTab,
  admin_email: presence.adminEmail,
  admin_name: presence.adminName ?? null,
  device_id: presence.deviceId ?? null,
  id: presence.id,
  last_seen_at: presence.lastSeenAt,
  role: presence.role ?? null,
  session_id: presence.sessionId ?? null,
  status: presence.status,
  store_id: normalizeStoreId(presence.storeId),
});

const fromSupabaseLockRow = (row: SupabaseAdminRecordLockRow): AdminRecordLock => ({
  acquiredAt: row.acquired_at,
  adminEmail: row.admin_email,
  adminName: row.admin_name ?? undefined,
  deviceId: row.device_id ?? undefined,
  entityId: row.entity_id,
  entityLabel: row.entity_label ?? undefined,
  entityType: row.entity_type,
  expiresAt: row.expires_at,
  id: row.id,
  sessionId: row.session_id ?? undefined,
  storeId: normalizeStoreId(row.store_id),
  updatedAt: row.updated_at,
});

const toSupabaseLockRow = (lock: AdminRecordLock): SupabaseAdminRecordLockRow => ({
  acquired_at: lock.acquiredAt,
  admin_email: lock.adminEmail,
  admin_name: lock.adminName ?? null,
  device_id: lock.deviceId ?? null,
  entity_id: lock.entityId,
  entity_label: lock.entityLabel ?? null,
  entity_type: lock.entityType,
  expires_at: lock.expiresAt,
  id: lock.id,
  session_id: lock.sessionId ?? null,
  store_id: normalizeStoreId(lock.storeId),
  updated_at: lock.updatedAt,
});

export const loadAdminPresences = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseAdminPresenceRow[]>(
        'admin_presence?select=*&order=last_seen_at.desc&limit=80',
      );
      const presences = rows.map(fromSupabasePresenceRow);
      await writeJsonStorage(ADMIN_PRESENCE_STORAGE_KEY, presences).catch(() => undefined);
      return presences;
    } catch {
      // Local fallback keeps coordination visible while Supabase policies are being applied.
    }
  }

  return readJsonStorage<AdminPresence[]>(ADMIN_PRESENCE_STORAGE_KEY, []);
};

export const saveAdminPresences = async (presences: AdminPresence[]) => {
  await writeJsonStorage(ADMIN_PRESENCE_STORAGE_KEY, presences.slice(0, 80));
};

export const upsertAdminPresence = async (presence: AdminPresence) => {
  const currentPresences = await loadAdminPresences();
  const nextPresences = [
    presence,
    ...currentPresences.filter((currentPresence) => currentPresence.id !== presence.id),
  ].slice(0, 80);

  await saveAdminPresences(nextPresences);

  if (isSupabaseConfigured()) {
    await supabaseFetch('admin_presence?on_conflict=id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: toSupabasePresenceRow(presence),
    }).catch(() => undefined);
  }

  return nextPresences;
};

export const loadAdminRecordLocks = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseAdminRecordLockRow[]>(
        'admin_record_locks?select=*&order=updated_at.desc&limit=120',
      );
      const locks = rows.map(fromSupabaseLockRow);
      await writeJsonStorage(ADMIN_RECORD_LOCKS_STORAGE_KEY, locks).catch(() => undefined);
      return locks;
    } catch {
      // Local fallback keeps edit protection visible while Supabase policies are being applied.
    }
  }

  return readJsonStorage<AdminRecordLock[]>(ADMIN_RECORD_LOCKS_STORAGE_KEY, []);
};

export const saveAdminRecordLocks = async (locks: AdminRecordLock[]) => {
  await writeJsonStorage(ADMIN_RECORD_LOCKS_STORAGE_KEY, locks.slice(0, 120));
};

export const acquireAdminRecordLock = async ({
  currentAdminEmail,
  lock,
}: {
  currentAdminEmail?: string;
  lock: AdminRecordLock;
}) => {
  const currentLocks = await loadAdminRecordLocks();
  const activeLock = findActiveRecordLock({
    entityId: lock.entityId,
    entityType: lock.entityType,
    locks: currentLocks,
  });

  if (isRecordLockedByOther({ currentAdminEmail, lock: activeLock })) {
    return {
      acquired: false,
      lock: activeLock,
      locks: currentLocks,
    };
  }

  const nextLocks = [
    lock,
    ...currentLocks.filter((currentLock) => currentLock.id !== lock.id),
  ].slice(0, 120);

  await saveAdminRecordLocks(nextLocks);

  if (isSupabaseConfigured()) {
    await supabaseFetch('admin_record_locks?on_conflict=id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: toSupabaseLockRow(lock),
    }).catch(() => undefined);
  }

  return {
    acquired: true,
    lock,
    locks: nextLocks,
  };
};

export const releaseAdminRecordLock = async ({
  adminEmail,
  entityId,
  entityType,
}: {
  adminEmail?: string;
  entityId: string;
  entityType: AdminRecordLockEntityType;
}) => {
  const lockId = createAdminRecordLockId({ entityId, entityType });
  const normalizedEmail = adminEmail?.trim().toLowerCase();
  const nextLocks = (await loadAdminRecordLocks()).filter(
    (lock) => lock.id !== lockId || (normalizedEmail && lock.adminEmail.trim().toLowerCase() !== normalizedEmail),
  );

  await saveAdminRecordLocks(nextLocks);

  if (isSupabaseConfigured()) {
    await supabaseFetch(`admin_record_locks?id=eq.${encodeURIComponent(lockId)}`, {
      method: 'DELETE',
    }).catch(() => undefined);
  }

  return nextLocks;
};
