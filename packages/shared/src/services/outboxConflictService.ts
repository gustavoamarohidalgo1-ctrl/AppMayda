import {
  applyOutboxConflictResolution,
  type OutboxConflictResolution,
} from '../utils/outbox';
import { loadOutboxEntries, saveOutboxEntries } from './outboxService';
import { appendSyncEvent } from './syncCenterService';

const resolutionMessages: Record<OutboxConflictResolution, string> = {
  discard: 'Conflicto descartado del outbox.',
  manual: 'Conflicto marcado para resolucion manual.',
  retry: 'Conflicto reprogramado para reintento inmediato.',
  use_local: 'Conflicto resuelto usando la version local.',
};

export const resolveOutboxConflictEntry = async (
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
