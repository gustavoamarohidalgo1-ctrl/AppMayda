import { createSyncEvent, type SyncEvent, type SyncEventDomain, type SyncEventLevel } from '../utils/syncCenter';
import { readJsonStorage, writeJsonStorage } from './storageService';

const SYNC_EVENTS_STORAGE_KEY = '@appmayda/sync-events';
const MAX_SYNC_EVENTS = 30;

export const loadSyncEvents = async () => {
  return readJsonStorage<SyncEvent[]>(SYNC_EVENTS_STORAGE_KEY, []);
};

export const saveSyncEvents = async (events: SyncEvent[]) => {
  await writeJsonStorage(SYNC_EVENTS_STORAGE_KEY, events.slice(0, MAX_SYNC_EVENTS));
};

export const appendSyncEvent = async ({
  detail,
  domain,
  entityId,
  level,
  message,
}: {
  detail?: string;
  domain: SyncEventDomain;
  entityId?: string;
  level: SyncEventLevel;
  message: string;
}) => {
  const currentEvents = await loadSyncEvents();
  const nextEvents = [
    createSyncEvent({
      detail,
      domain,
      entityId,
      level,
      message,
    }),
    ...currentEvents,
  ].slice(0, MAX_SYNC_EVENTS);

  await saveSyncEvents(nextEvents);
  return nextEvents;
};
