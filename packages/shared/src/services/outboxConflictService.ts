import {
  applyOutboxConflictResolution,
  type OutboxConflictResolution,
} from '../utils/outbox';
import { loadOutboxEntries, saveOutboxEntries } from './outboxService';
import { appendSyncEvent } from './syncCenterService';

const resolutionMessages: Record<OutboxConflictResolution, string> = {
  discard: 'Accion descartada del outbox.',
  manual: 'Accion marcada para resolucion manual.',
  retry: 'Accion reprogramada para reintento inmediato.',
  use_local: 'Conflicto resuelto usando la version local.',
};

export const resolveOutboxEntry = async (
  entryId: string,
  resolution: OutboxConflictResolution,
) => {
  const currentEntries = await loadOutboxEntries();
  const targetEntry = currentEntries.find((entry) => entry.id === entryId);
  const nextEntries = applyOutboxConflictResolution(currentEntries, entryId, resolution);

  await saveOutboxEntries(nextEntries);

  if (targetEntry) {
    await appendSyncEvent({
      detail: targetEntry.conflictReason ?? targetEntry.lastError,
      domain: targetEntry.actionType.startsWith('customer_') ? 'customer-orders' : 'admin-orders',
      entityId: targetEntry.entityId,
      level: resolution === 'retry' ? 'warning' : 'info',
      message: resolutionMessages[resolution],
    }).catch(() => undefined);
  }

  return nextEntries;
};

export const resolveOutboxConflictEntry = resolveOutboxEntry;
