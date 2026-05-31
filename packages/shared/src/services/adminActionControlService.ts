import {
  applyAdminUndoAction,
  buildAdminBulkActionPreview,
  createAdminUndoAction,
  type AdminBulkActionPreview,
  type AdminBulkActionType,
  type AdminBulkEntityType,
  type AdminUndoAction,
} from '../utils/adminBulkActions';
import {
  buildAdminCommandPalette,
  type AdminCommandPaletteItem,
} from '../utils/adminCommandPalette';
import type { FeatureFlagConfig } from '../utils/featureFlags';
import type { AdminGlobalSearchResult } from '../utils/adminGlobalSearch';
import {
  buildEntityTimeline,
  type EntityTimelineEvent,
  type EntityTimelineType,
} from '../utils/entityTimeline';
import {
  buildOfflineConflictCenterReport,
  resolveOfflineConflictRecord,
  type OfflineConflictRecord,
  type OfflineConflictResolution,
} from '../utils/offlineConflictCenter';
import {
  buildOrderSlaReport,
  type OrderSlaReport,
  type OrderSlaThresholds,
} from '../utils/orderSla';
import { normalizeStoreId } from '../utils/multiStore';
import {
  loadAdminOrderCourierHistory,
  loadAdminOrderPaymentHistory,
  loadAdminOrderStatusHistory,
  loadAdminOrders,
  type AdminOrder,
} from './adminOrderService';
import { loadApprovalRequests } from './approvalRequestService';
import { loadAuditEvents, loadCriticalAuditEvents } from './auditService';
import { resolveOutboxEntry } from './outboxConflictService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ENTITY_TIMELINE_STORAGE_KEY = '@appmayda/admin-entity-timeline-events';
const OFFLINE_CONFLICTS_STORAGE_KEY = '@appmayda/admin-offline-conflict-records';
const ADMIN_BULK_ACTIONS_STORAGE_KEY = '@appmayda/admin-bulk-action-runs';
const ADMIN_UNDO_ACTIONS_STORAGE_KEY = '@appmayda/admin-undo-actions';

type EntityTimelineRow = {
  action: string;
  actor_email?: string | null;
  after_data?: unknown;
  approval_request_id?: string | null;
  before_data?: unknown;
  created_at: string;
  critical_audit_event_id?: string | null;
  detail?: string | null;
  entity_id: string;
  entity_type: string;
  id: string;
  metadata?: Record<string, unknown> | null;
  source?: EntityTimelineEvent['source'] | null;
  store_id?: string | null;
  title?: string | null;
};

type OfflineConflictRecordRow = {
  action_label?: string | null;
  created_at: string;
  entity_id: string;
  entity_type: string;
  field_diffs?: OfflineConflictRecord['fieldDiffs'] | null;
  id: string;
  local_data?: unknown;
  merged_data?: unknown;
  reason?: string | null;
  remote_actor?: string | null;
  remote_data?: unknown;
  resolution?: OfflineConflictResolution | null;
  resolved_at?: string | null;
  resolved_by?: string | null;
  selected_data?: unknown;
  status?: OfflineConflictRecord['status'] | null;
  updated_at: string;
};

type BulkActionRun = AdminBulkActionPreview & {
  actorEmail?: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
  status: 'applied' | 'cancelled' | 'pending' | 'rolled_back';
};

type AdminCommandPaletteItemRow = {
  action: AdminCommandPaletteItem['action'];
  detail: string;
  disabled?: boolean | null;
  entity_id?: string | null;
  id: string;
  kind: AdminCommandPaletteItem['kind'];
  priority: number;
  reason?: string | null;
  search_term: string;
  target_tab: AdminCommandPaletteItem['targetTab'];
  title: string;
};

const fromEntityTimelineRow = (row: EntityTimelineRow): EntityTimelineEvent => ({
  action: row.action,
  actorEmail: row.actor_email ?? undefined,
  approvalRequestId: row.approval_request_id ?? undefined,
  changes: [
    ...(row.before_data !== undefined || row.after_data !== undefined
      ? [{ after: row.after_data, before: row.before_data, field: 'data' }]
      : []),
  ],
  createdAt: row.created_at,
  criticalAuditEventId: row.critical_audit_event_id ?? undefined,
  detail: row.detail ?? '',
  entityId: row.entity_id,
  entityType: row.entity_type,
  id: row.id,
  metadata: row.metadata ?? undefined,
  source: row.source ?? 'manual',
  storeId: normalizeStoreId(row.store_id),
  title: row.title ?? row.action,
});

const toEntityTimelineRow = (event: EntityTimelineEvent): EntityTimelineRow => ({
  action: event.action,
  actor_email: event.actorEmail ?? null,
  after_data: event.changes.length === 1 ? event.changes[0].after : event.changes,
  approval_request_id: event.approvalRequestId ?? null,
  before_data: event.changes.length === 1 ? event.changes[0].before : undefined,
  created_at: event.createdAt,
  critical_audit_event_id: event.criticalAuditEventId ?? null,
  detail: event.detail,
  entity_id: event.entityId,
  entity_type: String(event.entityType),
  id: event.id,
  metadata: event.metadata ?? {},
  source: event.source,
  store_id: normalizeStoreId(event.storeId),
  title: event.title,
});

const fromOfflineConflictRow = (row: OfflineConflictRecordRow): OfflineConflictRecord => ({
  actionLabel: row.action_label ?? 'Conflicto offline',
  createdAt: row.created_at,
  entityId: row.entity_id,
  entityType: row.entity_type,
  fieldDiffs: row.field_diffs ?? [],
  id: row.id,
  localData: row.local_data,
  mergedData: row.merged_data,
  reason: row.reason ?? 'Conflicto pendiente de resolver.',
  remoteActor: row.remote_actor ?? undefined,
  remoteData: row.remote_data,
  resolution: row.resolution ?? undefined,
  resolvedAt: row.resolved_at ?? undefined,
  resolvedBy: row.resolved_by ?? undefined,
  selectedData: row.selected_data,
  status: row.status ?? 'pending',
  updatedAt: row.updated_at,
});

const toOfflineConflictRow = (record: OfflineConflictRecord): OfflineConflictRecordRow => ({
  action_label: record.actionLabel,
  created_at: record.createdAt,
  entity_id: record.entityId,
  entity_type: record.entityType,
  field_diffs: record.fieldDiffs,
  id: record.id,
  local_data: record.localData,
  merged_data: record.mergedData,
  reason: record.reason,
  remote_actor: record.remoteActor ?? null,
  remote_data: record.remoteData,
  resolution: record.resolution ?? null,
  resolved_at: record.resolvedAt ?? null,
  resolved_by: record.resolvedBy ?? null,
  selected_data: record.selectedData,
  status: record.status,
  updated_at: record.updatedAt,
});

const fromAdminCommandPaletteItemRow = (
  row: AdminCommandPaletteItemRow,
): AdminCommandPaletteItem => ({
  action: row.action,
  detail: row.detail,
  disabled: row.disabled ?? undefined,
  entityId: row.entity_id ?? undefined,
  id: row.id,
  kind: row.kind,
  priority: row.priority,
  reason: row.reason ?? undefined,
  searchTerm: row.search_term,
  targetTab: row.target_tab,
  title: row.title,
});

const mergeById = <Item extends { id: string; updatedAt?: string; createdAt?: string }>(
  first: Item[],
  second: Item[],
) => {
  const byId = new Map<string, Item>();

  [...first, ...second].forEach((item) => {
    const current = byId.get(item.id);
    const itemTime = Date.parse(item.updatedAt ?? item.createdAt ?? '');
    const currentTime = Date.parse(current?.updatedAt ?? current?.createdAt ?? '');

    if (!current || itemTime >= currentTime) {
      byId.set(item.id, item);
    }
  });

  return [...byId.values()];
};

export const loadEntityTimeline = async ({
  entityId,
  entityType,
  limit = 80,
}: {
  entityId: string;
  entityType: EntityTimelineType | string;
  limit?: number;
}) => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<EntityTimelineRow[]>('rpc/get_entity_timeline', {
        method: 'POST',
        body: {
          entity_id_input: entityId,
          entity_type_input: entityType,
          limit_input: limit,
        },
      });

      return {
        events: rows.map(fromEntityTimelineRow),
        summary: {
          approvalCount: rows.filter((row) => row.source === 'approval').length,
          changeCount: rows.length,
          criticalCount: rows.filter((row) => row.source === 'critical_audit').length,
          latestAt: rows[0]?.created_at,
          totalCount: rows.length,
        },
      };
    } catch {
      // The local builder keeps support timelines usable while the RPC rolls out.
    }
  }

  const [auditEvents, criticalAuditEvents, approvalRequests, statusHistory, paymentHistory, courierHistory, manualEvents] =
    await Promise.all([
      loadAuditEvents(),
      loadCriticalAuditEvents(),
      loadApprovalRequests(),
      loadAdminOrderStatusHistory(),
      loadAdminOrderPaymentHistory(),
      loadAdminOrderCourierHistory(),
      readJsonStorage<EntityTimelineEvent[]>(ENTITY_TIMELINE_STORAGE_KEY, []),
    ]);

  return buildEntityTimeline({
    approvalRequests,
    auditEvents,
    courierHistory,
    criticalAuditEvents,
    entityId,
    entityType,
    limit,
    manualEvents,
    paymentHistory,
    statusHistory,
  });
};

export const recordEntityTimelineEvent = async (event: EntityTimelineEvent) => {
  const localEvents = await readJsonStorage<EntityTimelineEvent[]>(ENTITY_TIMELINE_STORAGE_KEY, []);
  const nextEvents = mergeById([event], localEvents).slice(0, 400);

  await writeJsonStorage(ENTITY_TIMELINE_STORAGE_KEY, nextEvents);

  if (isSupabaseConfigured()) {
    await supabaseFetch('entity_timeline_events?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: toEntityTimelineRow(event),
    }).catch(() => undefined);
  }

  return event;
};

export const loadOfflineConflictCenter = async () => {
  const localRecords = await readJsonStorage<OfflineConflictRecord[]>(OFFLINE_CONFLICTS_STORAGE_KEY, []);

  if (!isSupabaseConfigured()) {
    return buildOfflineConflictCenterReport(localRecords);
  }

  try {
    const rows = await supabaseFetch<OfflineConflictRecordRow[]>(
      'offline_conflict_records?select=*&order=updated_at.desc&limit=120',
    );
    const mergedRecords = mergeById(localRecords, rows.map(fromOfflineConflictRow));
    await writeJsonStorage(OFFLINE_CONFLICTS_STORAGE_KEY, mergedRecords).catch(() => undefined);

    return buildOfflineConflictCenterReport(mergedRecords);
  } catch {
    return buildOfflineConflictCenterReport(localRecords);
  }
};

export const saveOfflineConflictRecord = async (record: OfflineConflictRecord) => {
  const report = await loadOfflineConflictCenter();
  const nextRecords = mergeById([record], report.conflicts).slice(0, 200);

  await writeJsonStorage(OFFLINE_CONFLICTS_STORAGE_KEY, nextRecords);

  if (isSupabaseConfigured()) {
    await supabaseFetch('offline_conflict_records?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: toOfflineConflictRow(record),
    }).catch(() => undefined);
  }

  return record;
};

export const resolveAdminOfflineConflict = async ({
  mergedData,
  record,
  resolution,
  resolvedBy,
}: {
  mergedData?: unknown;
  record: OfflineConflictRecord;
  resolution: OfflineConflictResolution;
  resolvedBy?: string;
}) => {
  const resolvedRecord = resolveOfflineConflictRecord({
    mergedData,
    record,
    resolution,
    resolvedBy,
  });

  await saveOfflineConflictRecord(resolvedRecord);

  if (resolution === 'discard' || resolution === 'manual' || resolution === 'retry' || resolution === 'use_local') {
    await resolveOutboxEntry(record.id, resolution).catch(() => undefined);
  }

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/resolve_offline_conflict', {
      method: 'POST',
      body: {
        conflict_input: toOfflineConflictRow(resolvedRecord),
      },
    }).catch(() => undefined);
  }

  return resolvedRecord;
};

export const loadAdminCommandPalette = async ({
  canCloseCash,
  featureFlags,
  globalSearchResults,
  limit,
  pendingApprovalCount,
  pendingConflictCount,
  query,
}: {
  canCloseCash?: boolean;
  featureFlags?: FeatureFlagConfig;
  globalSearchResults?: AdminGlobalSearchResult[];
  limit?: number;
  pendingApprovalCount?: number;
  pendingConflictCount?: number;
  query: string;
}) => {
  if (isSupabaseConfigured() && query.trim().length >= 2) {
    try {
      const rows = await supabaseFetch<AdminCommandPaletteItemRow[]>('rpc/get_admin_command_palette', {
        method: 'POST',
        body: {
          limit_input: limit ?? 12,
          query_input: query,
        },
      });
      const items = rows.map(fromAdminCommandPaletteItemRow);

      if (items.length > 0) {
        return {
          items,
          query,
          summary: {
            commandCount: items.filter((item) => item.kind === 'command').length,
            disabledCount: items.filter((item) => item.disabled).length,
            entityCount: items.filter((item) => item.kind === 'entity').length,
            totalCount: items.length,
          },
        };
      }
    } catch {
      // Static command palette remains available without the RPC.
    }
  }

  return buildAdminCommandPalette({
    canCloseCash,
    featureFlags,
    globalSearchResults,
    limit,
    pendingApprovalCount,
    pendingConflictCount,
    query,
  });
};

export const registerAdminBulkAction = async ({
  actionType,
  actorEmail,
  entityIds,
  entityType,
  metadata,
}: {
  actionType: AdminBulkActionType;
  actorEmail?: string;
  entityIds: string[];
  entityType: AdminBulkEntityType;
  metadata?: Record<string, unknown>;
}) => {
  const preview = buildAdminBulkActionPreview({ actionType, entityIds, entityType });
  const run: BulkActionRun = {
    ...preview,
    actorEmail,
    createdAt: new Date().toISOString(),
    metadata,
    status: preview.blockedReason ? 'cancelled' : 'pending',
  };
  const runs = await readJsonStorage<BulkActionRun[]>(ADMIN_BULK_ACTIONS_STORAGE_KEY, []);
  const nextRuns = mergeById([run], runs).slice(0, 120);

  await writeJsonStorage(ADMIN_BULK_ACTIONS_STORAGE_KEY, nextRuns);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/register_admin_bulk_action', {
      method: 'POST',
      body: {
        action_input: {
          action_type: actionType,
          actor_email: actorEmail ?? null,
          entity_ids: preview.affectedEntityIds,
          entity_type: entityType,
          metadata: metadata ?? {},
        },
      },
    }).catch(() => undefined);
  }

  return run;
};

export const registerAdminUndoAction = async ({
  actionType,
  actorEmail,
  entityId,
  entityType,
  payload,
  rollbackPayload,
  windowMinutes,
}: {
  actionType: string;
  actorEmail?: string;
  entityId: string;
  entityType: string;
  payload?: unknown;
  rollbackPayload: unknown;
  windowMinutes?: number;
}) => {
  const action = createAdminUndoAction({
    actionType,
    actorEmail,
    entityId,
    entityType,
    payload,
    rollbackPayload,
    windowMinutes,
  });
  const actions = await readJsonStorage<AdminUndoAction[]>(ADMIN_UNDO_ACTIONS_STORAGE_KEY, []);
  const nextActions = mergeById([action], actions).slice(0, 200);

  await writeJsonStorage(ADMIN_UNDO_ACTIONS_STORAGE_KEY, nextActions);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/register_admin_undo_action', {
      method: 'POST',
      body: {
        undo_input: action,
      },
    }).catch(() => undefined);
  }

  return action;
};

export const applyRegisteredAdminUndoAction = async (actionId: string) => {
  const actions = await readJsonStorage<AdminUndoAction[]>(ADMIN_UNDO_ACTIONS_STORAGE_KEY, []);
  const targetAction = actions.find((action) => action.id === actionId);

  if (!targetAction) {
    return null;
  }

  const nextAction = applyAdminUndoAction(targetAction);
  const nextActions = actions.map((action) => (action.id === actionId ? nextAction : action));

  await writeJsonStorage(ADMIN_UNDO_ACTIONS_STORAGE_KEY, nextActions);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/apply_admin_undo_action', {
      method: 'POST',
      body: {
        action_id_input: actionId,
      },
    }).catch(() => undefined);
  }

  return nextAction;
};

export const loadOrderSlaReport = async ({
  now,
  orders,
  thresholds,
}: {
  now?: Date;
  orders?: AdminOrder[];
  thresholds?: Partial<OrderSlaThresholds>;
} = {}): Promise<OrderSlaReport> => {
  const [resolvedOrders, statusHistory, paymentHistory] = await Promise.all([
    orders ? Promise.resolve(orders) : loadAdminOrders(),
    loadAdminOrderStatusHistory(),
    loadAdminOrderPaymentHistory(),
  ]);

  return buildOrderSlaReport({
    now,
    orders: resolvedOrders,
    paymentHistory,
    statusHistory,
    thresholds,
  });
};
