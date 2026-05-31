import { getReadableSyncError } from '../utils/syncCenter';
import {
  APPMAYDA_APP_VERSION,
  type AppErrorEvent,
  type AppErrorMetadataValue,
  type AppErrorSeverity,
  type AppErrorSurface,
} from '../utils/errorMonitoring';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { isSupabaseConfigured, loadSupabaseSession, supabaseFetch } from './supabaseClient';

const APP_ERROR_EVENTS_STORAGE_KEY = '@appmayda/app-error-events';
const MAX_APP_ERROR_EVENTS = 120;
export { APPMAYDA_APP_VERSION, createErrorBoundaryMetadata, summarizeAppErrorEvents } from '../utils/errorMonitoring';
export type { AppErrorEvent, AppErrorMetadataValue, AppErrorSeverity, AppErrorSurface };

export type RecordAppErrorEventInput = {
  action: string;
  actorEmail?: string;
  appSurface: AppErrorSurface;
  appVersion?: string;
  deviceId?: string;
  entityId?: string;
  entityType?: string;
  error?: unknown;
  message?: string;
  metadata?: Record<string, AppErrorMetadataValue>;
  screen: string;
  sessionId?: string;
  severity?: AppErrorSeverity;
};

type SupabaseAppErrorEvent = {
  action: string;
  actor_email?: string | null;
  app_surface: AppErrorSurface;
  app_version: string;
  created_at: string;
  device_id?: string | null;
  entity_id?: string | null;
  entity_type?: string | null;
  id: string;
  message: string;
  metadata?: Record<string, AppErrorMetadataValue> | null;
  screen: string;
  session_id?: string | null;
  severity: AppErrorSeverity;
  stack?: string | null;
};

const createAppErrorEventId = () => {
  const timeSegment = Date.now().toString(36);
  const randomSegment = Math.random().toString(36).slice(2, 10);

  return `err-${timeSegment}-${randomSegment}`;
};

const truncateText = (value: string | undefined, maxLength: number) => {
  const normalizedValue = value?.trim() ?? '';

  return normalizedValue.length > maxLength ? normalizedValue.slice(0, maxLength) : normalizedValue;
};

const getErrorStack = (error: unknown) => {
  if (error instanceof Error && error.stack) {
    return error.stack;
  }

  return undefined;
};

const fromSupabaseAppErrorEvent = (event: SupabaseAppErrorEvent): AppErrorEvent => ({
  action: event.action,
  actorEmail: event.actor_email ?? undefined,
  appSurface: event.app_surface,
  appVersion: event.app_version,
  createdAt: event.created_at,
  deviceId: event.device_id ?? undefined,
  entityId: event.entity_id ?? undefined,
  entityType: event.entity_type ?? undefined,
  id: event.id,
  message: event.message,
  metadata: event.metadata ?? undefined,
  screen: event.screen,
  sessionId: event.session_id ?? undefined,
  severity: event.severity,
  stack: event.stack ?? undefined,
});

const toSupabaseAppErrorEvent = (event: AppErrorEvent) => ({
  action: event.action,
  actor_email: event.actorEmail ?? '',
  app_surface: event.appSurface,
  app_version: event.appVersion,
  created_at: event.createdAt,
  device_id: event.deviceId ?? '',
  entity_id: event.entityId ?? '',
  entity_type: event.entityType ?? '',
  id: event.id,
  message: event.message,
  metadata: event.metadata ?? {},
  screen: event.screen,
  session_id: event.sessionId ?? null,
  severity: event.severity,
  stack: event.stack ?? null,
});

export const createAppErrorEvent = async (input: RecordAppErrorEventInput): Promise<AppErrorEvent> => {
  const session = await loadSupabaseSession();
  const message = truncateText(input.message ?? getReadableSyncError(input.error), 2000);

  return {
    action: truncateText(input.action, 120),
    actorEmail: input.actorEmail ?? session?.email,
    appSurface: input.appSurface,
    appVersion: input.appVersion ?? APPMAYDA_APP_VERSION,
    createdAt: new Date().toISOString(),
    deviceId: input.deviceId,
    entityId: input.entityId,
    entityType: input.entityType,
    id: createAppErrorEventId(),
    message: message || 'Error desconocido',
    metadata: input.metadata,
    screen: truncateText(input.screen, 120),
    sessionId: input.sessionId,
    severity: input.severity ?? 'error',
    stack: truncateText(getErrorStack(input.error), 8000) || undefined,
  };
};

export const loadAppErrorEvents = async () => {
  const localEvents = await readJsonStorage<AppErrorEvent[]>(APP_ERROR_EVENTS_STORAGE_KEY, []);

  if (!isSupabaseConfigured()) {
    return localEvents;
  }

  try {
    const rows = await supabaseFetch<SupabaseAppErrorEvent[]>(
      'app_error_events?select=*&order=created_at.desc&limit=120',
    );
    const remoteEvents = rows.map(fromSupabaseAppErrorEvent);

    await writeJsonStorage(APP_ERROR_EVENTS_STORAGE_KEY, remoteEvents).catch(() => undefined);
    return remoteEvents;
  } catch {
    return localEvents;
  }
};

export const recordAppErrorEvent = async (input: RecordAppErrorEventInput) => {
  const event = await createAppErrorEvent(input);
  const currentEvents = await readJsonStorage<AppErrorEvent[]>(APP_ERROR_EVENTS_STORAGE_KEY, []);
  const nextEvents = [event, ...currentEvents].slice(0, MAX_APP_ERROR_EVENTS);

  await writeJsonStorage(APP_ERROR_EVENTS_STORAGE_KEY, nextEvents);

  if (isSupabaseConfigured()) {
    await supabaseFetch('app_error_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: toSupabaseAppErrorEvent(event),
    }).catch(() => undefined);
  }

  return event;
};
