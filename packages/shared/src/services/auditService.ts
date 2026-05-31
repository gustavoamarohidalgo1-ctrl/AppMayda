import { isSupabaseConfigured, loadSupabaseSession, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const AUDIT_STORAGE_KEY = '@appmayda/audit-events';
const ADMIN_DEVICE_ID_KEY = '@appmayda/admin-device-id';

export type AuditEntityType = 'admin_user' | 'category' | 'order' | 'product' | 'promotion' | 'report' | 'stock';
export type AuditMetadataValue =
  | AuditMetadataValue[]
  | boolean
  | null
  | number
  | string
  | { [key: string]: AuditMetadataValue };

export type AuditEvent = {
  id: string;
  action: string;
  actorEmail: string;
  createdAt: string;
  deviceId: string;
  detail: string;
  entityId: string;
  entityType: AuditEntityType;
  metadata?: Record<string, AuditMetadataValue>;
  riskLevel: 'high' | 'normal';
  sessionId?: string;
};

type SupabaseAuditEvent = {
  action: string;
  actor_email: string;
  created_at: string;
  device_id?: string | null;
  detail: string;
  entity_id: string;
  entity_type: AuditEntityType;
  id: string;
  metadata?: Record<string, AuditMetadataValue> | null;
  risk_level?: 'high' | 'normal' | null;
  session_id?: string | null;
};

type AuditEventInput = Omit<AuditEvent, 'actorEmail' | 'createdAt' | 'deviceId' | 'id' | 'riskLevel'> & {
  actorEmail?: string;
  deviceId?: string;
  riskLevel?: 'high' | 'normal';
};

export type CriticalAuditEvent = AuditEvent & {
  sourceAuditEventId?: string;
};

type SupabaseCriticalAuditEvent = SupabaseAuditEvent & {
  source_audit_event_id?: string | null;
};

const fromSupabaseAuditEvent = (event: SupabaseAuditEvent): AuditEvent => ({
  action: event.action,
  actorEmail: event.actor_email,
  createdAt: event.created_at,
  deviceId: event.device_id ?? 'unknown-device',
  detail: event.detail,
  entityId: event.entity_id,
  entityType: event.entity_type,
  id: event.id,
  metadata: event.metadata ?? undefined,
  riskLevel: event.risk_level ?? 'normal',
  sessionId: event.session_id ?? undefined,
});

const toSupabaseAuditEvent = (event: AuditEvent) => ({
  action: event.action,
  actor_email: event.actorEmail,
  created_at: event.createdAt,
  device_id: event.deviceId,
  detail: event.detail,
  entity_id: event.entityId,
  entity_type: event.entityType,
  metadata: event.metadata ?? {},
  risk_level: event.riskLevel,
  session_id: event.sessionId ?? null,
});

const fromSupabaseCriticalAuditEvent = (event: SupabaseCriticalAuditEvent): CriticalAuditEvent => ({
  ...fromSupabaseAuditEvent(event),
  sourceAuditEventId: event.source_audit_event_id ?? undefined,
});

const toSupabaseCriticalAuditEvent = (event: AuditEvent) => ({
  ...toSupabaseAuditEvent(event),
  source_audit_event_id: event.id,
});

const createAuditEventId = () => {
  const timeSegment = Date.now().toString(36);
  const randomSegment = Math.random().toString(36).slice(2, 10);

  return `aud-${timeSegment}-${randomSegment}`;
};

const createAdminDeviceId = () => {
  const timeSegment = Date.now().toString(36);
  const randomSegment = Math.random().toString(36).slice(2, 10);

  return `dev-${timeSegment}-${randomSegment}`;
};

export const loadAdminDeviceId = async () => {
  const storedDeviceId = await readJsonStorage<string | null>(ADMIN_DEVICE_ID_KEY, null);

  if (storedDeviceId) {
    return storedDeviceId;
  }

  const nextDeviceId = createAdminDeviceId();

  await writeJsonStorage(ADMIN_DEVICE_ID_KEY, nextDeviceId);
  return nextDeviceId;
};

export const loadAuditEvents = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseAuditEvent[]>('audit_events?select=*&order=created_at.desc&limit=80');
      return rows.map(fromSupabaseAuditEvent);
    } catch {
      // Local audit keeps the admin useful while Supabase credentials or policies are being configured.
    }
  }

  return readJsonStorage<AuditEvent[]>(AUDIT_STORAGE_KEY, []);
};

export const loadCriticalAuditEvents = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseCriticalAuditEvent[]>(
        'admin_critical_audit_events?select=*&order=created_at.desc&limit=120',
      );
      return rows.map(fromSupabaseCriticalAuditEvent);
    } catch {
      // Critical audit is remote-first; normal audit remains the local fallback.
    }
  }

  return [] satisfies CriticalAuditEvent[];
};

const mirrorCriticalAuditEvent = async (event: AuditEvent) => {
  if (!isSupabaseConfigured() || event.riskLevel !== 'high') {
    return;
  }

  const criticalEvent = toSupabaseCriticalAuditEvent(event);

  await supabaseFetch('rpc/record_admin_critical_audit_event', {
    method: 'POST',
    body: {
      event_input: criticalEvent,
    },
  }).catch(() =>
    supabaseFetch('admin_critical_audit_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: criticalEvent,
    }).catch(() => undefined),
  );
};

export const recordAuditEvent = async (event: AuditEventInput) => {
  const session = await loadSupabaseSession();
  const deviceId = event.deviceId ?? (await loadAdminDeviceId());
  const nextEvent: AuditEvent = {
    ...event,
    actorEmail: event.actorEmail ?? session?.email ?? 'local-admin',
    createdAt: new Date().toISOString(),
    deviceId,
    id: createAuditEventId(),
    riskLevel: event.riskLevel ?? 'normal',
  };
  const currentEvents = await loadAuditEvents();
  const nextEvents = [nextEvent, ...currentEvents].slice(0, 80);

  await writeJsonStorage(AUDIT_STORAGE_KEY, nextEvents);

  if (isSupabaseConfigured()) {
    await supabaseFetch('audit_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: toSupabaseAuditEvent(nextEvent),
    }).catch(() => undefined);
    await mirrorCriticalAuditEvent(nextEvent);
  }

  return nextEvent;
};

export const recordCriticalAuditEvent = async (event: AuditEventInput) =>
  recordAuditEvent({
    ...event,
    riskLevel: 'high',
  });
