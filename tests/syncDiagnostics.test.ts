import assert from 'node:assert/strict';
import test from 'node:test';

import { buildSyncDiagnostics, createSyncDiagnosticsCsv } from '../packages/shared/src/utils/syncDiagnostics';
import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';

test('sync diagnostics groups failures and detects stale outbox actions', () => {
  const outboxEntries: OutboxEntry[] = [
    {
      actionType: 'admin_product_patch',
      attemptCount: 1,
      createdAt: '2026-05-21T14:40:00.000Z',
      entityId: 'p-001',
      id: 'admin_product_patch-p-001',
      lastAttemptAt: '2026-05-21T14:45:00.000Z',
      lastError: 'Network request failed',
      nextAttemptAt: '2026-05-21T14:50:00.000Z',
      payload: { productId: 'p-001' },
      priority: 'normal',
      status: 'failed',
      updatedAt: '2026-05-21T14:45:00.000Z',
    },
  ];

  const diagnostics = buildSyncDiagnostics({
    events: [
      {
        createdAt: '2026-05-21T14:46:00.000Z',
        detail: 'Network request failed',
        domain: 'admin-orders',
        entityId: 'p-001',
        id: 'evt-1',
        level: 'warning',
        message: 'Cambio de producto quedo pendiente.',
      },
      {
        createdAt: '2026-05-21T14:55:00.000Z',
        domain: 'admin-orders',
        entityId: 'MYD-1',
        id: 'evt-2',
        level: 'success',
        message: 'Outbox sincronizo customer_order_create.',
      },
    ],
    now: new Date('2026-05-21T15:00:00.000Z'),
    orders: [{ id: 'MYD-2', syncStatus: 'queued' } as AdminOrder],
    outboxEntries,
  });

  assert.equal(diagnostics.summaryTone, 'red');
  assert.equal(diagnostics.pendingOutboxCount, 1);
  assert.equal(diagnostics.staleOutboxCount, 1);
  assert.equal(diagnostics.pendingOrderCount, 1);
  assert.equal(diagnostics.topErrorGroups[0].count, 2);
  assert.match(createSyncDiagnosticsCsv(diagnostics), /pending_outbox/);
});
