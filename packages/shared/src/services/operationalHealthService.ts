import { fetch as expoFetch } from 'expo/fetch';

import type { OperationalNotification } from '../utils/operationalNotifications';
import {
  type OperationalAlertAcknowledgement,
  type OperationalAlertAcknowledgementStatus,
  type OperationalAlertEvent,
  type OperationalAlertEventStatus,
  type OperationalAlertSource,
  type ExternalAlertChannel,
  type ExternalAlertDelivery,
  type ExternalAlertDeliveryStatus,
  type OperationalHealthRun,
  type OperationalHealthRunStatus,
  type RpcRateLimitAlert,
  type SchemaMigrationRecord,
} from '../utils/operationalHealth';
import {
  isSupabaseConfigured,
  loadSupabaseClientId,
  loadSupabaseSession,
  supabaseConfig,
  supabaseFetch,
} from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

export type OperationalHealthRemoteSnapshot = {
  operationalAlertAcknowledgements: OperationalAlertAcknowledgement[];
  operationalAlertEvents: OperationalAlertEvent[];
  operationalHealthRuns: OperationalHealthRun[];
  externalAlertDeliveries: ExternalAlertDelivery[];
  rpcRateLimitAlerts: RpcRateLimitAlert[];
  schemaMigrations: SchemaMigrationRecord[];
};

export type SaveOperationalAlertAcknowledgementInput = {
  actorEmail?: string;
  alertId: string;
  alertKey: string;
  alertSource: OperationalAlertSource;
  note?: string;
  status: OperationalAlertAcknowledgementStatus;
};

type SupabaseRpcRateLimitAlert = {
  bucket: string;
  first_seen_at: string;
  id: string;
  last_seen_at: string;
  max_requests: number;
  observed_count: number;
  status: RpcRateLimitAlert['status'];
  window_seconds: number;
  window_start: string;
};

type SupabaseSchemaMigrationRecord = {
  applied_at: string;
  name: string;
  source: SchemaMigrationRecord['source'];
  version: string;
};

type SupabaseExternalAlertDelivery = {
  channel: ExternalAlertChannel;
  created_at: string;
  error_message?: string | null;
  id: string;
  notification_id: string;
  response_status?: number | null;
  status: ExternalAlertDeliveryStatus;
};

type SupabaseOperationalAlertAcknowledgement = {
  actor_email: string;
  alert_id: string;
  alert_key: string;
  alert_source: OperationalAlertSource;
  created_at: string;
  id: string;
  note: string;
  status: OperationalAlertAcknowledgementStatus;
  updated_at: string;
};

type SupabaseOperationalAlertEvent = {
  acknowledged_at?: string | null;
  acknowledged_by?: string | null;
  acknowledgement_note?: string | null;
  alert_id: string;
  alert_key: string;
  alert_source: OperationalAlertSource;
  closed_at?: string | null;
  created_at: string;
  detail: string;
  first_seen_at: string;
  id: string;
  last_notified_at?: string | null;
  last_seen_at: string;
  occurrence_count: number;
  severity: OperationalAlertEvent['severity'];
  status: OperationalAlertEventStatus;
  title: string;
  updated_at: string;
};

type SupabaseOperationalHealthRun = {
  channels?: string[] | null;
  closed_stale_count: number;
  created_at: string;
  duration_ms?: number | null;
  errors?: unknown[] | null;
  finished_at?: string | null;
  id: string;
  issues?: unknown[] | null;
  notified_issue_count: number;
  open_issue_count: number;
  sent_count: number;
  source: string;
  started_at: string;
  status: OperationalHealthRunStatus;
};

export type ExternalAlertDispatchResult = {
  deliveries: ExternalAlertDelivery[];
  sentCount: number;
};

const emptySnapshot: OperationalHealthRemoteSnapshot = {
  operationalAlertAcknowledgements: [],
  operationalAlertEvents: [],
  operationalHealthRuns: [],
  externalAlertDeliveries: [],
  rpcRateLimitAlerts: [],
  schemaMigrations: [],
};
const OPERATIONAL_ALERT_ACKNOWLEDGEMENTS_STORAGE_KEY = '@appmayda/operational-alert-acknowledgements';

const fromSupabaseRpcRateLimitAlert = (alert: SupabaseRpcRateLimitAlert): RpcRateLimitAlert => ({
  bucket: alert.bucket,
  firstSeenAt: alert.first_seen_at,
  id: alert.id,
  lastSeenAt: alert.last_seen_at,
  maxRequests: alert.max_requests,
  observedCount: alert.observed_count,
  status: alert.status,
  windowSeconds: alert.window_seconds,
  windowStart: alert.window_start,
});

const fromSupabaseSchemaMigration = (migration: SupabaseSchemaMigrationRecord): SchemaMigrationRecord => ({
  appliedAt: migration.applied_at,
  name: migration.name,
  source: migration.source,
  version: migration.version,
});

const fromSupabaseExternalAlertDelivery = (delivery: SupabaseExternalAlertDelivery): ExternalAlertDelivery => ({
  channel: delivery.channel,
  createdAt: delivery.created_at,
  errorMessage: delivery.error_message ?? undefined,
  id: delivery.id,
  notificationId: delivery.notification_id,
  responseStatus: delivery.response_status ?? undefined,
  status: delivery.status,
});

const fromSupabaseOperationalAlertAcknowledgement = (
  acknowledgement: SupabaseOperationalAlertAcknowledgement,
): OperationalAlertAcknowledgement => ({
  actorEmail: acknowledgement.actor_email,
  alertId: acknowledgement.alert_id,
  alertKey: acknowledgement.alert_key,
  alertSource: acknowledgement.alert_source,
  createdAt: acknowledgement.created_at,
  id: acknowledgement.id,
  note: acknowledgement.note,
  status: acknowledgement.status,
  updatedAt: acknowledgement.updated_at,
});

const fromSupabaseOperationalAlertEvent = (event: SupabaseOperationalAlertEvent): OperationalAlertEvent => ({
  acknowledgedAt: event.acknowledged_at ?? undefined,
  acknowledgedBy: event.acknowledged_by ?? undefined,
  acknowledgementNote: event.acknowledgement_note ?? undefined,
  alertId: event.alert_id,
  alertKey: event.alert_key,
  alertSource: event.alert_source,
  closedAt: event.closed_at ?? undefined,
  createdAt: event.created_at,
  detail: event.detail,
  firstSeenAt: event.first_seen_at,
  id: event.id,
  lastNotifiedAt: event.last_notified_at ?? undefined,
  lastSeenAt: event.last_seen_at,
  occurrenceCount: event.occurrence_count,
  severity: event.severity,
  status: event.status,
  title: event.title,
  updatedAt: event.updated_at,
});

const fromSupabaseOperationalHealthRun = (run: SupabaseOperationalHealthRun): OperationalHealthRun => ({
  channels: run.channels ?? [],
  closedStaleCount: run.closed_stale_count,
  createdAt: run.created_at,
  durationMs: run.duration_ms ?? undefined,
  errors: run.errors ?? [],
  finishedAt: run.finished_at ?? undefined,
  id: run.id,
  issues: run.issues ?? [],
  notifiedIssueCount: run.notified_issue_count,
  openIssueCount: run.open_issue_count,
  sentCount: run.sent_count,
  source: run.source,
  startedAt: run.started_at,
  status: run.status,
});

const safeRemoteRead = async <T>(path: string) => {
  try {
    return await supabaseFetch<T[]>(path);
  } catch {
    return [];
  }
};

const isExternalAlertChannel = (channel: string): channel is ExternalAlertChannel =>
  channel === 'email' || channel === 'slack' || channel === 'webhook' || channel === 'whatsapp';

const sortAcknowledgements = (acknowledgements: OperationalAlertAcknowledgement[]) =>
  [...acknowledgements].sort((first, second) =>
    Date.parse(second.updatedAt) - Date.parse(first.updatedAt),
  );

const loadLocalOperationalAlertAcknowledgements = async () =>
  sortAcknowledgements(
    await readJsonStorage<OperationalAlertAcknowledgement[]>(
      OPERATIONAL_ALERT_ACKNOWLEDGEMENTS_STORAGE_KEY,
      [],
    ),
  );

const saveLocalOperationalAlertAcknowledgement = async (
  input: SaveOperationalAlertAcknowledgementInput,
): Promise<OperationalAlertAcknowledgement> => {
  const current = await loadLocalOperationalAlertAcknowledgements();
  const now = new Date().toISOString();
  const existing = current.find((acknowledgement) =>
    acknowledgement.alertSource === input.alertSource && acknowledgement.alertKey === input.alertKey,
  );
  const acknowledgement: OperationalAlertAcknowledgement = {
    actorEmail: input.actorEmail ?? existing?.actorEmail ?? 'local-admin',
    alertId: input.alertId,
    alertKey: input.alertKey,
    alertSource: input.alertSource,
    createdAt: existing?.createdAt ?? now,
    id: existing?.id ?? `local-alert-ack-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    note: input.note?.trim() ?? '',
    status: input.status,
    updatedAt: now,
  };
  const next = [
    acknowledgement,
    ...current.filter((item) =>
      item.alertSource !== input.alertSource || item.alertKey !== input.alertKey,
    ),
  ].slice(0, 120);

  await writeJsonStorage(OPERATIONAL_ALERT_ACKNOWLEDGEMENTS_STORAGE_KEY, next);
  return acknowledgement;
};

export const loadOperationalHealthRemoteSnapshot = async (): Promise<OperationalHealthRemoteSnapshot> => {
  if (!isSupabaseConfigured()) {
    return {
      ...emptySnapshot,
      operationalAlertAcknowledgements: await loadLocalOperationalAlertAcknowledgements(),
    };
  }

  const [
    rateLimitRows,
    migrationRows,
    deliveryRows,
    acknowledgementRows,
    alertEventRows,
    healthRunRows,
  ] = await Promise.all([
    safeRemoteRead<SupabaseRpcRateLimitAlert>(
      'rpc_rate_limit_alerts?select=id,bucket,window_start,observed_count,max_requests,window_seconds,status,first_seen_at,last_seen_at&order=last_seen_at.desc&limit=30',
    ),
    safeRemoteRead<SupabaseSchemaMigrationRecord>(
      'schema_migrations?select=version,name,source,applied_at&order=version.desc&limit=60',
    ),
    safeRemoteRead<SupabaseExternalAlertDelivery>(
      'external_alert_deliveries?select=id,notification_id,channel,status,response_status,error_message,created_at&order=created_at.desc&limit=30',
    ),
    safeRemoteRead<SupabaseOperationalAlertAcknowledgement>(
      'operational_alert_acknowledgements?select=id,alert_source,alert_id,alert_key,status,note,actor_email,created_at,updated_at&order=updated_at.desc&limit=120',
    ),
    safeRemoteRead<SupabaseOperationalAlertEvent>(
      'operational_alert_events?select=id,alert_source,alert_id,alert_key,title,detail,severity,status,first_seen_at,last_seen_at,occurrence_count,last_notified_at,acknowledged_by,acknowledged_at,acknowledgement_note,closed_at,created_at,updated_at&order=last_seen_at.desc&limit=150',
    ),
    safeRemoteRead<SupabaseOperationalHealthRun>(
      'operational_health_runs?select=id,source,status,started_at,finished_at,duration_ms,open_issue_count,notified_issue_count,sent_count,closed_stale_count,channels,issues,errors,created_at&order=started_at.desc&limit=30',
    ),
  ]);

  return {
    operationalAlertAcknowledgements: acknowledgementRows.map(fromSupabaseOperationalAlertAcknowledgement),
    operationalAlertEvents: alertEventRows.map(fromSupabaseOperationalAlertEvent),
    operationalHealthRuns: healthRunRows.map(fromSupabaseOperationalHealthRun),
    externalAlertDeliveries: deliveryRows.map(fromSupabaseExternalAlertDelivery),
    rpcRateLimitAlerts: rateLimitRows.map(fromSupabaseRpcRateLimitAlert),
    schemaMigrations: migrationRows.map(fromSupabaseSchemaMigration),
  };
};

const syncOperationalAlertEventAcknowledgement = async (
  acknowledgement: OperationalAlertAcknowledgement,
) => {
  const closedAt = acknowledgement.status === 'resolved' || acknowledgement.status === 'ignored'
    ? acknowledgement.updatedAt
    : null;

  await supabaseFetch<unknown>(
    `operational_alert_events?alert_source=eq.${encodeURIComponent(acknowledgement.alertSource)}&alert_key=eq.${encodeURIComponent(acknowledgement.alertKey)}`,
    {
      method: 'PATCH',
      body: {
        acknowledged_at: acknowledgement.updatedAt,
        acknowledged_by: acknowledgement.actorEmail,
        acknowledgement_note: acknowledgement.note,
        closed_at: closedAt,
        status: acknowledgement.status,
      },
    },
  ).catch(() => undefined);
};

export const saveOperationalAlertAcknowledgement = async (
  input: SaveOperationalAlertAcknowledgementInput,
): Promise<OperationalAlertAcknowledgement> => {
  if (!isSupabaseConfigured()) {
    return saveLocalOperationalAlertAcknowledgement(input);
  }

  const session = await loadSupabaseSession();
  const actorEmail = input.actorEmail ?? session?.email ?? '';
  const now = new Date().toISOString();
  const [acknowledgement] = await supabaseFetch<SupabaseOperationalAlertAcknowledgement[]>(
    'operational_alert_acknowledgements?on_conflict=alert_source,alert_key&select=id,alert_source,alert_id,alert_key,status,note,actor_email,created_at,updated_at',
    {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: {
        actor_email: actorEmail,
        alert_id: input.alertId,
        alert_key: input.alertKey,
        alert_source: input.alertSource,
        note: input.note?.trim() ?? '',
        status: input.status,
        updated_at: now,
      },
    },
  );

  if (!acknowledgement) {
    throw new Error('No se pudo guardar el estado de la alerta.');
  }

  const mappedAcknowledgement = fromSupabaseOperationalAlertAcknowledgement(acknowledgement);
  await syncOperationalAlertEventAcknowledgement(mappedAcknowledgement);
  return mappedAcknowledgement;
};

export const sendExternalOperationalAlert = async (
  notification: OperationalNotification,
): Promise<ExternalAlertDispatchResult> => {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured.');
  }

  const session = await loadSupabaseSession();
  const authorizationToken = session?.accessToken ?? supabaseConfig.anonKey;
  const clientId = await loadSupabaseClientId();
  const channels = notification.channels.filter(isExternalAlertChannel);
  const response = await expoFetch(`${supabaseConfig.url}/functions/v1/dispatch-operational-alert`, {
    method: 'POST',
    headers: {
      apikey: supabaseConfig.anonKey,
      Authorization: `Bearer ${authorizationToken}`,
      'Content-Type': 'application/json',
      'X-AppMayda-Client-Id': clientId,
    },
    body: JSON.stringify({
      channels,
      notification,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || 'No se pudo enviar la alerta externa.');
  }

  const payload = await response.json() as {
    deliveries?: SupabaseExternalAlertDelivery[];
    sentCount?: number;
  };

  return {
    deliveries: (payload.deliveries ?? []).map(fromSupabaseExternalAlertDelivery),
    sentCount: payload.sentCount ?? 0,
  };
};
