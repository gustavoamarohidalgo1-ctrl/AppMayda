import assert from 'node:assert/strict';
import test from 'node:test';

import { buildInventoryReconciliation } from '../packages/shared/src/utils/inventoryConsistency';
import type { Product } from '../packages/shared/src/types/shop';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';

const products: Product[] = [
  {
    active: true,
    categoryId: 'pantry',
    description: 'Rice',
    id: 'p-001',
    imageUrl: 'rice.png',
    name: 'Rice',
    price: 8,
    stock: 10,
    unit: 'kg',
  },
  {
    active: true,
    categoryId: 'pantry',
    description: 'Oil',
    id: 'p-002',
    imageUrl: 'oil.png',
    name: 'Oil',
    price: 12,
    stock: 4,
    unit: 'botella',
  },
];

test('inventory reconciliation flags remote, movement and outbox differences', () => {
  const reconciliation = buildInventoryReconciliation({
    localProducts: products,
    movements: [
      { createdAt: '2026-05-21T15:00:00.000Z', nextStock: 10, productId: 'p-001' },
      { createdAt: '2026-05-21T15:01:00.000Z', nextStock: 6, productId: 'p-002' },
    ],
    outboxEntries: [
      {
        actionType: 'admin_stock_adjustment',
        attemptCount: 0,
        createdAt: '2026-05-21T15:02:00.000Z',
        entityId: 'p-002',
        id: 'admin_stock_adjustment-p-002-op',
        nextAttemptAt: '2026-05-21T15:02:00.000Z',
        payload: { productId: 'p-002' },
        priority: 'high',
        status: 'queued',
        updatedAt: '2026-05-21T15:02:00.000Z',
      } satisfies OutboxEntry,
    ],
    remoteProducts: [
      { id: 'p-001', name: 'Rice', stock: 9 },
      { id: 'p-002', name: 'Oil', stock: 4 },
    ],
  });

  assert.equal(reconciliation.summary.issueCount, 2);
  assert.equal(reconciliation.summary.remoteMismatchCount, 1);
  assert.equal(reconciliation.summary.movementMismatchCount, 1);
  assert.equal(reconciliation.lines[0].issue, 'remote_mismatch');
  assert.equal(reconciliation.lines[1].issue, 'movement_mismatch');
  assert.equal(reconciliation.lines[1].pendingOutboxCount, 1);
});
