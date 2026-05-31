import {
  createOutboxEntry,
  markOutboxAttemptFailed,
  markOutboxAttemptStarted,
  markOutboxAttemptSynced,
  markOutboxConflict,
  markOutboxRetryNow,
  shouldReplaceOutboxEntry,
  sortOutboxEntriesForAttempt,
  summarizeOutboxEntries,
  type OutboxActionType,
  type OutboxEntry,
  type OutboxPriority,
} from '../utils/outbox';
import { readJsonStorage, writeJsonStorage } from './storageService';

const OUTBOX_STORAGE_KEY = '@appmayda/outbox-v2';
const MAX_OUTBOX_ENTRIES = 80;

export const loadOutboxEntries = async () => readJsonStorage<OutboxEntry[]>(OUTBOX_STORAGE_KEY, []);

export const saveOutboxEntries = async (entries: OutboxEntry[]) => {
  await writeJsonStorage(
    OUTBOX_STORAGE_KEY,
    entries
      .filter((entry) => entry.status !== 'synced')
      .slice(0, MAX_OUTBOX_ENTRIES),
  );
};

export const upsertOutboxEntry = async <Payload>({
  actionType,
  entityId,
  operationId,
  payload,
  priority = 'normal',
}: {
  actionType: OutboxActionType;
  entityId: string;
  operationId?: string;
  payload: Payload;
  priority?: OutboxPriority;
}) => {
  const currentEntries = await loadOutboxEntries();
  const nextEntry = createOutboxEntry({
    actionType,
    entityId,
    operationId,
    payload,
    priority,
  });
  const retainedEntries = shouldReplaceOutboxEntry(actionType)
    ? currentEntries.filter((entry) => entry.id !== nextEntry.id)
    : currentEntries;
  const nextEntries = [
    nextEntry,
    ...retainedEntries,
  ].slice(0, MAX_OUTBOX_ENTRIES);

  await saveOutboxEntries(nextEntries);
  return nextEntry;
};

export const markOutboxEntryFailed = async (entryId: string, error: string) => {
  const currentEntries = await loadOutboxEntries();
  const nextEntries = currentEntries.map((entry) =>
    entry.id === entryId ? markOutboxAttemptFailed(entry, error) : entry,
  );

  await saveOutboxEntries(nextEntries);
  return nextEntries;
};

export const markOutboxEntrySyncing = async (entryId: string) => {
  const currentEntries = await loadOutboxEntries();
  const nextEntries = currentEntries.map((entry) =>
    entry.id === entryId ? markOutboxAttemptStarted(entry) : entry,
  );

  await saveOutboxEntries(nextEntries);
  return nextEntries;
};

export const markOutboxEntrySynced = async (entryId: string) => {
  const currentEntries = await loadOutboxEntries();
  const nextEntries = currentEntries.map((entry) =>
    entry.id === entryId ? markOutboxAttemptSynced(entry) : entry,
  );

  await saveOutboxEntries(nextEntries);
  return nextEntries;
};

export const markOutboxEntryConflict = async (entryId: string, conflictReason: string) => {
  const currentEntries = await loadOutboxEntries();
  const nextEntries = currentEntries.map((entry) =>
    entry.id === entryId ? markOutboxConflict(entry, conflictReason) : entry,
  );

  await saveOutboxEntries(nextEntries);
  return nextEntries;
};

export const retryFailedOutboxEntriesNow = async () => {
  const currentEntries = await loadOutboxEntries();
  const nextEntries = currentEntries.map((entry) =>
    entry.status === 'failed' ? markOutboxRetryNow(entry) : entry,
  );

  if (JSON.stringify(nextEntries) !== JSON.stringify(currentEntries)) {
    await saveOutboxEntries(nextEntries);
  }

  return nextEntries;
};

export const removeOutboxEntriesForEntityAction = async ({
  actionType,
  entityId,
}: {
  actionType: OutboxActionType;
  entityId: string;
}) => {
  const currentEntries = await loadOutboxEntries();
  const nextEntries = currentEntries.filter(
    (entry) => entry.actionType !== actionType || entry.entityId !== entityId,
  );

  if (nextEntries.length !== currentEntries.length) {
    await saveOutboxEntries(nextEntries);
  }

  return nextEntries;
};

export const getOutboxStatus = async () => {
  const entries = await loadOutboxEntries();

  return {
    entries,
    readyEntries: sortOutboxEntriesForAttempt(entries),
    summary: summarizeOutboxEntries(entries),
  };
};
