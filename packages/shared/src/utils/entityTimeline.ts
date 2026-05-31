import type {
  AdminOrderCourierHistoryEvent,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
} from '../services/adminOrderService';
import type { AuditEvent, CriticalAuditEvent } from '../services/auditService';
import type { CriticalApprovalRequest } from './approvalWorkflow';
import { normalizeStoreId } from './multiStore';

export type EntityTimelineType =
  | 'admin_user'
  | 'cash'
  | 'customer'
  | 'order'
  | 'product'
  | 'stock'
  | 'transfer'
  | 'user';

export type EntityTimelineSource =
  | 'approval'
  | 'audit'
  | 'critical_audit'
  | 'manual'
  | 'order_courier'
  | 'order_payment'
  | 'order_status';

export type EntityTimelineChange = {
  after?: unknown;
  before?: unknown;
  field: string;
};

export type EntityTimelineEvent = {
  action: string;
  actorEmail?: string;
  approvalRequestId?: string;
  changes: EntityTimelineChange[];
  createdAt: string;
  criticalAuditEventId?: string;
  detail: string;
  entityId: string;
  entityType: EntityTimelineType | string;
  id: string;
  metadata?: Record<string, unknown>;
  source: EntityTimelineSource;
  storeId?: string;
  title: string;
};

export type EntityTimelineReport = {
  events: EntityTimelineEvent[];
  summary: {
    approvalCount: number;
    changeCount: number;
    criticalCount: number;
    latestAt?: string;
    totalCount: number;
  };
};

type TimelineMetadata = Record<string, unknown>;

type BuildEntityTimelineInput = {
  approvalRequests?: CriticalApprovalRequest[];
  auditEvents?: AuditEvent[];
  courierHistory?: AdminOrderCourierHistoryEvent[];
  criticalAuditEvents?: CriticalAuditEvent[];
  entityId: string;
  entityType: EntityTimelineType | string;
  limit?: number;
  manualEvents?: EntityTimelineEvent[];
  paymentHistory?: AdminOrderPaymentHistoryEvent[];
  statusHistory?: AdminOrderStatusHistoryEvent[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getRecord = (metadata: TimelineMetadata | undefined, key: string) => {
  const value = metadata?.[key];

  return isRecord(value) ? value : undefined;
};

const getChangedFields = (metadata: TimelineMetadata | undefined) => {
  const fields = metadata?.changed_fields ?? metadata?.changedFields;

  if (!Array.isArray(fields)) {
    return [] satisfies string[];
  }

  return fields.filter((field): field is string => typeof field === 'string' && field.trim().length > 0);
};

const getChangesFromMetadata = (metadata: TimelineMetadata | undefined): EntityTimelineChange[] => {
  const beforeData = getRecord(metadata, 'before') ?? getRecord(metadata, 'before_data') ?? getRecord(metadata, 'beforeData');
  const afterData = getRecord(metadata, 'after') ?? getRecord(metadata, 'after_data') ?? getRecord(metadata, 'afterData');
  const changedFields = getChangedFields(metadata);

  if (changedFields.length === 0 && beforeData && afterData) {
    return [...new Set([...Object.keys(beforeData), ...Object.keys(afterData)])]
      .filter((field) => JSON.stringify(beforeData[field]) !== JSON.stringify(afterData[field]))
      .map((field) => ({
        after: afterData[field],
        before: beforeData[field],
        field,
      }));
  }

  return changedFields.map((field) => ({
    after: afterData?.[field],
    before: beforeData?.[field],
    field,
  }));
};

const humanizeAction = (action: string) =>
  action
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (letter) => letter.toUpperCase());

const isSameEntity = (eventEntityType: string, eventEntityId: string, entityType: string, entityId: string) =>
  eventEntityId === entityId && eventEntityType === entityType;

const fromAuditEvent = (event: AuditEvent, source: EntityTimelineSource): EntityTimelineEvent => ({
  action: event.action,
  actorEmail: event.actorEmail,
  changes: getChangesFromMetadata(event.metadata),
  createdAt: event.createdAt,
  criticalAuditEventId: source === 'critical_audit' ? event.id : undefined,
  detail: event.detail,
  entityId: event.entityId,
  entityType: event.entityType,
  id: `${source}-${event.id}`,
  metadata: event.metadata,
  source,
  storeId: normalizeStoreId(event.metadata?.store_id as string | undefined),
  title: event.detail || humanizeAction(event.action),
});

const fromApprovalRequest = (
  request: CriticalApprovalRequest,
  entityType: EntityTimelineType | string,
): EntityTimelineEvent => ({
  action: request.requirement.action,
  actorEmail: request.approvedBy ?? request.rejectedBy ?? request.requestedBy,
  approvalRequestId: request.id,
  changes: [
    {
      after: request.status,
      before: 'pending_owner',
      field: 'approval_status',
    },
  ],
  createdAt: request.approvedAt ?? request.rejectedAt ?? request.createdAt,
  detail: request.reason || request.requirement.detail,
  entityId: request.targetId,
  entityType,
  id: `approval-${request.id}`,
  metadata: {
    evidence: request.evidence,
    requestedBy: request.requestedBy,
    status: request.status,
  },
  source: 'approval',
  title: request.requirement.title,
});

const fromStatusHistory = (event: AdminOrderStatusHistoryEvent): EntityTimelineEvent => ({
  action: 'order_status_change',
  actorEmail: event.actorEmail,
  changes: [{ after: event.nextStatus, before: event.previousStatus, field: 'status' }],
  createdAt: event.changedAt,
  detail: `${event.previousStatus ?? 'inicio'} -> ${event.nextStatus}`,
  entityId: event.orderId,
  entityType: 'order',
  id: `order-status-${event.id}`,
  metadata: { source: event.source },
  source: 'order_status',
  title: 'Cambio de estado',
});

const fromPaymentHistory = (event: AdminOrderPaymentHistoryEvent): EntityTimelineEvent => ({
  action: 'order_payment_status_change',
  actorEmail: event.actorEmail,
  changes: [{ after: event.nextPaymentStatus, before: event.previousPaymentStatus, field: 'payment_status' }],
  createdAt: event.changedAt,
  detail: event.note || `${event.previousPaymentStatus ?? 'inicio'} -> ${event.nextPaymentStatus}`,
  entityId: event.orderId,
  entityType: 'order',
  id: `order-payment-${event.id}`,
  metadata: { source: event.source },
  source: 'order_payment',
  title: 'Cambio de pago',
});

const fromCourierHistory = (event: AdminOrderCourierHistoryEvent): EntityTimelineEvent => ({
  action: 'order_courier_assignment',
  actorEmail: event.actorEmail,
  changes: [{ after: event.nextCourierEmail, before: event.previousCourierEmail, field: 'courier_email' }],
  createdAt: event.changedAt,
  detail: `${event.previousCourierEmail ?? 'sin repartidor'} -> ${event.nextCourierEmail ?? 'sin repartidor'}`,
  entityId: event.orderId,
  entityType: 'order',
  id: `order-courier-${event.id}`,
  metadata: { source: event.source },
  source: 'order_courier',
  title: 'Asignacion de repartidor',
});

export const buildEntityTimeline = ({
  approvalRequests = [],
  auditEvents = [],
  courierHistory = [],
  criticalAuditEvents = [],
  entityId,
  entityType,
  limit = 80,
  manualEvents = [],
  paymentHistory = [],
  statusHistory = [],
}: BuildEntityTimelineInput): EntityTimelineReport => {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit) || 80));
  const events = [
    ...manualEvents.filter((event) => isSameEntity(String(event.entityType), event.entityId, String(entityType), entityId)),
    ...auditEvents
      .filter((event) => isSameEntity(event.entityType, event.entityId, String(entityType), entityId))
      .map((event) => fromAuditEvent(event, 'audit')),
    ...criticalAuditEvents
      .filter((event) => isSameEntity(event.entityType, event.entityId, String(entityType), entityId))
      .map((event) => fromAuditEvent(event, 'critical_audit')),
    ...approvalRequests
      .filter((request) => request.targetId === entityId)
      .map((request) => fromApprovalRequest(request, entityType)),
    ...(entityType === 'order' ? statusHistory.filter((event) => event.orderId === entityId).map(fromStatusHistory) : []),
    ...(entityType === 'order' ? paymentHistory.filter((event) => event.orderId === entityId).map(fromPaymentHistory) : []),
    ...(entityType === 'order' ? courierHistory.filter((event) => event.orderId === entityId).map(fromCourierHistory) : []),
  ]
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt))
    .slice(0, safeLimit);

  return {
    events,
    summary: {
      approvalCount: events.filter((event) => event.source === 'approval').length,
      changeCount: events.reduce((total, event) => total + event.changes.length, 0),
      criticalCount: events.filter((event) => event.source === 'critical_audit').length,
      latestAt: events[0]?.createdAt,
      totalCount: events.length,
    },
  };
};
