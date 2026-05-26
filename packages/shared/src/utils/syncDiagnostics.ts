import type { AdminOrder } from '../services/adminOrderService';
import type { OutboxEntry } from './outbox';
import type { SyncEvent } from './syncCenter';

export type SyncDiagnosticErrorGroup = {
  count: number;
  entityId: string;
  label: string;
  latestAt?: string;
};

export type SyncDiagnostics = {
  failedOutboxCount: number;
  lastFailureAt?: string;
  lastSuccessAt?: string;
  pendingOutboxCount: number;
  pendingOrderCount: number;
  staleOutboxCount: number;
  summaryLabel: string;
  summaryTone: 'green' | 'red' | 'yellow';
  topErrorGroups: SyncDiagnosticErrorGroup[];
};

const STALE_OUTBOX_MS = 10 * 60 * 1000;

const parseTime = (value?: string) => {
  const time = value ? Date.parse(value) : Number.NaN;

  return Number.isNaN(time) ? 0 : time;
};

const maxDate = (values: Array<string | undefined>) => {
  const sortedValues = values
    .filter((value): value is string => Boolean(value))
    .sort((first, second) => parseTime(second) - parseTime(first));

  return sortedValues[0];
};

export const buildSyncDiagnostics = ({
  events,
  now = new Date(),
  orders,
  outboxEntries,
}: {
  events: SyncEvent[];
  now?: Date;
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
}): SyncDiagnostics => {
  const pendingOutboxEntries = outboxEntries.filter((entry) =>
    entry.status === 'queued' || entry.status === 'failed' || entry.status === 'syncing' || entry.status === 'conflict',
  );
  const failedOutboxEntries = outboxEntries.filter((entry) => entry.status === 'failed' || entry.status === 'conflict');
  const staleOutboxEntries = pendingOutboxEntries.filter((entry) => {
    const referenceTime = parseTime(entry.lastAttemptAt ?? entry.updatedAt ?? entry.createdAt);
    return referenceTime > 0 && now.getTime() - referenceTime >= STALE_OUTBOX_MS;
  });
  const pendingOrderCount = orders.filter((order) =>
    order.syncStatus === 'queued' || order.syncStatus === 'syncing' || order.syncStatus === 'failed',
  ).length;
  const errorGroups = new Map<string, SyncDiagnosticErrorGroup>();

  failedOutboxEntries.forEach((entry) => {
    const label = entry.lastError ?? entry.conflictReason ?? entry.actionType;
    const key = `${entry.entityId}|${label}`;
    const currentGroup = errorGroups.get(key);

    errorGroups.set(key, {
      count: (currentGroup?.count ?? 0) + 1,
      entityId: entry.entityId,
      label,
      latestAt: maxDate([currentGroup?.latestAt, entry.lastAttemptAt, entry.updatedAt]),
    });
  });

  events
    .filter((event) => event.level === 'error' || event.level === 'warning')
    .forEach((event) => {
      const label = event.detail ?? event.message;
      const entityId = event.entityId ?? event.domain;
      const key = `${entityId}|${label}`;
      const currentGroup = errorGroups.get(key);

      errorGroups.set(key, {
        count: (currentGroup?.count ?? 0) + 1,
        entityId,
        label,
        latestAt: maxDate([currentGroup?.latestAt, event.createdAt]),
      });
    });

  const topErrorGroups = [...errorGroups.values()]
    .sort((first, second) => {
      if (second.count !== first.count) {
        return second.count - first.count;
      }

      return parseTime(second.latestAt) - parseTime(first.latestAt);
    })
    .slice(0, 5);
  const lastSuccessAt = maxDate(events.filter((event) => event.level === 'success').map((event) => event.createdAt));
  const lastFailureAt = maxDate(
    events.filter((event) => event.level === 'error' || event.level === 'warning').map((event) => event.createdAt),
  );
  const summaryTone = failedOutboxEntries.length > 0 || staleOutboxEntries.length > 0 ? 'red' : pendingOutboxEntries.length > 0 || pendingOrderCount > 0 ? 'yellow' : 'green';

  return {
    failedOutboxCount: failedOutboxEntries.length,
    lastFailureAt,
    lastSuccessAt,
    pendingOutboxCount: pendingOutboxEntries.length,
    pendingOrderCount,
    staleOutboxCount: staleOutboxEntries.length,
    summaryLabel: summaryTone === 'red' ? 'Requiere revision' : summaryTone === 'yellow' ? 'Pendiente' : 'Saludable',
    summaryTone,
    topErrorGroups,
  };
};

export const createSyncDiagnosticsCsv = (diagnostics: SyncDiagnostics) => {
  const rows = [
    ['metric', 'value'],
    ['summary', diagnostics.summaryLabel],
    ['pending_outbox', String(diagnostics.pendingOutboxCount)],
    ['failed_outbox', String(diagnostics.failedOutboxCount)],
    ['stale_outbox', String(diagnostics.staleOutboxCount)],
    ['pending_orders', String(diagnostics.pendingOrderCount)],
    ['last_success_at', diagnostics.lastSuccessAt ?? ''],
    ['last_failure_at', diagnostics.lastFailureAt ?? ''],
    ['error_groups', String(diagnostics.topErrorGroups.length)],
    ...diagnostics.topErrorGroups.map((group) => [
      `error:${group.entityId}`,
      `${group.count} | ${group.label} | ${group.latestAt ?? ''}`,
    ]),
  ];

  return rows
    .map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(','))
    .join('\n');
};
