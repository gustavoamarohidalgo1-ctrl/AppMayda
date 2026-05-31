import type { AdminRole } from '../services/adminAuthService';
import type { AdminTab } from './adminPermissions';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';

export type AdminPresenceStatus = 'active' | 'idle';
export type AdminRecordLockEntityType = 'cash_closure' | 'claim' | 'order' | 'product';

export type AdminPresence = {
  activeTab: AdminTab;
  adminEmail: string;
  adminName?: string;
  deviceId?: string;
  id: string;
  lastSeenAt: string;
  role?: AdminRole;
  sessionId?: string;
  status: AdminPresenceStatus;
  storeId: string;
};

export type AdminRecordLock = {
  acquiredAt: string;
  adminEmail: string;
  adminName?: string;
  deviceId?: string;
  entityId: string;
  entityLabel?: string;
  entityType: AdminRecordLockEntityType;
  expiresAt: string;
  id: string;
  sessionId?: string;
  storeId: string;
  updatedAt: string;
};

export type AdminPresenceCenter = {
  activePresences: AdminPresence[];
  blockingLocks: AdminRecordLock[];
  ownLocks: AdminRecordLock[];
  staleLocks: AdminRecordLock[];
  stalePresences: AdminPresence[];
  summary: {
    activeAdminCount: number;
    blockingLockCount: number;
    ownLockCount: number;
    staleLockCount: number;
    stalePresenceCount: number;
  };
};

const DEFAULT_PRESENCE_STALE_MS = 2 * 60 * 1000;
const DEFAULT_LOCK_TTL_MS = 2 * 60 * 1000;

const normalizeEmail = (email?: string) => email?.trim().toLowerCase() ?? '';
const parseTime = (value?: string) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

export const createAdminPresenceId = ({
  adminEmail,
  deviceId,
  sessionId,
}: {
  adminEmail: string;
  deviceId?: string;
  sessionId?: string;
}) => `${normalizeEmail(adminEmail) || 'admin'}:${deviceId || sessionId || 'local'}`;

export const createAdminRecordLockId = ({
  entityId,
  entityType,
}: {
  entityId: string;
  entityType: AdminRecordLockEntityType;
}) => `${entityType}:${entityId}`;

export const createAdminPresence = ({
  activeTab,
  adminEmail,
  adminName,
  deviceId,
  lastSeenAt = new Date().toISOString(),
  role,
  sessionId,
  status = 'active',
  storeId = DEFAULT_STORE_ID,
}: Omit<AdminPresence, 'id' | 'storeId'> & {
  id?: string;
  storeId?: string;
}): AdminPresence => ({
  activeTab,
  adminEmail: normalizeEmail(adminEmail) || adminEmail,
  adminName: adminName?.trim() || undefined,
  deviceId: deviceId?.trim() || undefined,
  id: createAdminPresenceId({ adminEmail, deviceId, sessionId }),
  lastSeenAt,
  role,
  sessionId: sessionId?.trim() || undefined,
  status,
  storeId: normalizeStoreId(storeId),
});

export const createAdminRecordLock = ({
  acquiredAt = new Date().toISOString(),
  adminEmail,
  adminName,
  deviceId,
  entityId,
  entityLabel,
  entityType,
  expiresAt,
  sessionId,
  storeId = DEFAULT_STORE_ID,
  ttlMs = DEFAULT_LOCK_TTL_MS,
}: {
  acquiredAt?: string;
  adminEmail: string;
  adminName?: string;
  deviceId?: string;
  entityId: string;
  entityLabel?: string;
  entityType: AdminRecordLockEntityType;
  expiresAt?: string;
  sessionId?: string;
  storeId?: string;
  ttlMs?: number;
}): AdminRecordLock => {
  const acquiredTimestamp = parseTime(acquiredAt) || Date.now();
  const normalizedAcquiredAt = new Date(acquiredTimestamp).toISOString();

  return {
    acquiredAt: normalizedAcquiredAt,
    adminEmail: normalizeEmail(adminEmail) || adminEmail,
    adminName: adminName?.trim() || undefined,
    deviceId: deviceId?.trim() || undefined,
    entityId,
    entityLabel: entityLabel?.trim() || undefined,
    entityType,
    expiresAt: expiresAt ?? new Date(acquiredTimestamp + ttlMs).toISOString(),
    id: createAdminRecordLockId({ entityId, entityType }),
    sessionId: sessionId?.trim() || undefined,
    storeId: normalizeStoreId(storeId),
    updatedAt: normalizedAcquiredAt,
  };
};

export const isAdminPresenceStale = (
  presence: Pick<AdminPresence, 'lastSeenAt'>,
  now: Date | string = new Date(),
  staleMs = DEFAULT_PRESENCE_STALE_MS,
) => parseTime(presence.lastSeenAt) + staleMs < parseTime(now instanceof Date ? now.toISOString() : now);

export const isRecordLockExpired = (
  lock: Pick<AdminRecordLock, 'expiresAt'>,
  now: Date | string = new Date(),
) => parseTime(lock.expiresAt) <= parseTime(now instanceof Date ? now.toISOString() : now);

export const isRecordLockedByOther = ({
  currentAdminEmail,
  lock,
  now = new Date(),
}: {
  currentAdminEmail?: string;
  lock?: AdminRecordLock | null;
  now?: Date | string;
}) => {
  if (!lock || isRecordLockExpired(lock, now)) {
    return false;
  }

  const currentEmail = normalizeEmail(currentAdminEmail);

  return Boolean(currentEmail) && normalizeEmail(lock.adminEmail) !== currentEmail;
};

export const getRecordLockWarning = ({
  currentAdminEmail,
  lock,
  now = new Date(),
}: {
  currentAdminEmail?: string;
  lock?: AdminRecordLock | null;
  now?: Date | string;
}) => {
  if (!isRecordLockedByOther({ currentAdminEmail, lock, now }) || !lock) {
    return null;
  }

  const owner = lock.adminName || lock.adminEmail || 'otro admin';
  const target = lock.entityLabel || lock.entityId;

  return `${target} lo esta editando ${owner}. Puedes mirar, pero espera o coordina antes de guardar.`;
};

export const findActiveRecordLock = ({
  entityId,
  entityType,
  locks,
  now = new Date(),
}: {
  entityId: string;
  entityType: AdminRecordLockEntityType;
  locks: AdminRecordLock[];
  now?: Date | string;
}) =>
  locks.find(
    (lock) =>
      lock.entityId === entityId &&
      lock.entityType === entityType &&
      !isRecordLockExpired(lock, now),
  );

export const buildAdminPresenceCenter = ({
  currentAdminEmail,
  locks = [],
  now = new Date(),
  presences = [],
}: {
  currentAdminEmail?: string;
  locks?: AdminRecordLock[];
  now?: Date | string;
  presences?: AdminPresence[];
}): AdminPresenceCenter => {
  const normalizedEmail = normalizeEmail(currentAdminEmail);
  const activePresences = presences.filter((presence) => !isAdminPresenceStale(presence, now));
  const stalePresences = presences.filter((presence) => isAdminPresenceStale(presence, now));
  const staleLocks = locks.filter((lock) => isRecordLockExpired(lock, now));
  const activeLocks = locks.filter((lock) => !isRecordLockExpired(lock, now));
  const ownLocks = activeLocks.filter((lock) => normalizeEmail(lock.adminEmail) === normalizedEmail);
  const blockingLocks = activeLocks.filter((lock) => normalizeEmail(lock.adminEmail) !== normalizedEmail);

  return {
    activePresences: [...activePresences].sort((first, second) => parseTime(second.lastSeenAt) - parseTime(first.lastSeenAt)),
    blockingLocks: [...blockingLocks].sort((first, second) => parseTime(second.updatedAt) - parseTime(first.updatedAt)),
    ownLocks,
    staleLocks,
    stalePresences,
    summary: {
      activeAdminCount: activePresences.length,
      blockingLockCount: blockingLocks.length,
      ownLockCount: ownLocks.length,
      staleLockCount: staleLocks.length,
      stalePresenceCount: stalePresences.length,
    },
  };
};
