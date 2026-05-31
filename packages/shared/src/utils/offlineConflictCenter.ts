import type { OutboxConflictResolution, OutboxEntry } from './outbox';
import { getOutboxActionLabel } from './outbox';

export type OfflineConflictResolution = OutboxConflictResolution | 'merge' | 'use_remote';
export type OfflineConflictStatus = 'discarded' | 'manual' | 'pending' | 'resolved' | 'retrying';

export type OfflineConflictFieldDiff = {
  field: string;
  hasConflict: boolean;
  localValue?: unknown;
  mergedValue?: unknown;
  remoteValue?: unknown;
};

export type OfflineConflictRecord = {
  actionLabel: string;
  createdAt: string;
  entityId: string;
  entityType: string;
  fieldDiffs: OfflineConflictFieldDiff[];
  id: string;
  localData?: unknown;
  mergedData?: unknown;
  reason: string;
  remoteActor?: string;
  remoteData?: unknown;
  resolution?: OfflineConflictResolution;
  resolvedAt?: string;
  resolvedBy?: string;
  selectedData?: unknown;
  status: OfflineConflictStatus;
  updatedAt: string;
};

export type OfflineConflictCenterReport = {
  conflicts: OfflineConflictRecord[];
  summary: {
    discardedCount: number;
    manualCount: number;
    pendingCount: number;
    resolvedCount: number;
    retryingCount: number;
    totalCount: number;
  };
};

const statusRank: Record<OfflineConflictStatus, number> = {
  pending: 0,
  manual: 1,
  retrying: 2,
  resolved: 3,
  discarded: 4,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeForCompare = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(normalizeForCompare);
  }

  if (isRecord(value)) {
    return Object.keys(value)
      .sort()
      .reduce<Record<string, unknown>>((normalized, key) => {
        normalized[key] = normalizeForCompare(value[key]);
        return normalized;
      }, {});
  }

  return value;
};

const stableStringify = (value: unknown) => JSON.stringify(normalizeForCompare(value));

const getComparableFields = (localData: unknown, remoteData: unknown, mergedData?: unknown) => {
  if (!isRecord(localData) || !isRecord(remoteData)) {
    return ['_value'];
  }

  const mergedRecord = isRecord(mergedData) ? mergedData : {};

  return [...new Set([...Object.keys(localData), ...Object.keys(remoteData), ...Object.keys(mergedRecord)])].sort();
};

const getValue = (value: unknown, field: string) => {
  if (field === '_value') {
    return value;
  }

  return isRecord(value) ? value[field] : undefined;
};

export const diffOfflineConflictFields = (
  localData: unknown,
  remoteData: unknown,
  mergedData?: unknown,
): OfflineConflictFieldDiff[] =>
  getComparableFields(localData, remoteData, mergedData).map((field) => {
    const localValue = getValue(localData, field);
    const remoteValue = getValue(remoteData, field);
    const mergedValue = getValue(mergedData, field);

    return {
      field,
      hasConflict: stableStringify(localValue) !== stableStringify(remoteValue),
      localValue,
      mergedValue,
      remoteValue,
    };
  });

const getConflictEntityType = (entry: OutboxEntry) => {
  if (entry.actionType.includes('product') || entry.actionType.includes('stock')) {
    return 'product';
  }

  if (entry.actionType.includes('cash')) {
    return 'cash';
  }

  return 'order';
};

export const createOfflineConflictRecordFromOutboxEntry = (
  entry: OutboxEntry,
): OfflineConflictRecord => {
  const localData = entry.localSnapshot ?? entry.payload;
  const remoteData = entry.remoteSnapshot;

  return {
    actionLabel: getOutboxActionLabel(entry.actionType),
    createdAt: entry.createdAt,
    entityId: entry.entityId,
    entityType: getConflictEntityType(entry),
    fieldDiffs: diffOfflineConflictFields(localData, remoteData),
    id: entry.id,
    localData,
    reason: entry.conflictReason ?? entry.lastError ?? 'Conflicto pendiente de resolver.',
    remoteActor: entry.remoteActor,
    remoteData,
    status: 'pending',
    updatedAt: entry.updatedAt,
  };
};

export const resolveOfflineConflictRecord = ({
  mergedData,
  now = new Date(),
  record,
  resolution,
  resolvedBy,
}: {
  mergedData?: unknown;
  now?: Date;
  record: OfflineConflictRecord;
  resolution: OfflineConflictResolution;
  resolvedBy?: string;
}): OfflineConflictRecord => {
  const selectedData =
    resolution === 'use_local'
      ? record.localData
      : resolution === 'use_remote'
        ? record.remoteData
        : resolution === 'merge'
          ? mergedData ?? record.mergedData
          : undefined;
  const status: OfflineConflictStatus =
    resolution === 'retry'
      ? 'retrying'
      : resolution === 'discard'
        ? 'discarded'
        : resolution === 'manual'
          ? 'manual'
          : 'resolved';

  return {
    ...record,
    fieldDiffs: diffOfflineConflictFields(record.localData, record.remoteData, mergedData ?? record.mergedData),
    mergedData: mergedData ?? record.mergedData,
    resolution,
    resolvedAt: now.toISOString(),
    resolvedBy,
    selectedData,
    status,
    updatedAt: now.toISOString(),
  };
};

export const buildOfflineConflictCenterReport = (
  conflicts: OfflineConflictRecord[],
): OfflineConflictCenterReport => {
  const sortedConflicts = [...conflicts].sort((first, second) => {
    const statusDelta = statusRank[first.status] - statusRank[second.status];

    if (statusDelta !== 0) {
      return statusDelta;
    }

    return Date.parse(second.updatedAt) - Date.parse(first.updatedAt);
  });
  const countByStatus = (status: OfflineConflictStatus) =>
    sortedConflicts.filter((conflict) => conflict.status === status).length;

  return {
    conflicts: sortedConflicts,
    summary: {
      discardedCount: countByStatus('discarded'),
      manualCount: countByStatus('manual'),
      pendingCount: countByStatus('pending'),
      resolvedCount: countByStatus('resolved'),
      retryingCount: countByStatus('retrying'),
      totalCount: sortedConflicts.length,
    },
  };
};
