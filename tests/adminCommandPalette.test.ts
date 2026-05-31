import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAdminCommandPalette } from '../packages/shared/src/utils/adminCommandPalette';
import type { AdminGlobalSearchResult } from '../packages/shared/src/utils/adminGlobalSearch';

const orderResult: AdminGlobalSearchResult = {
  detail: '987654321 - Yape - Avena',
  entityId: 'ORD-CMD-1',
  id: 'order-ORD-CMD-1',
  kind: 'order',
  searchTerm: 'ORD-CMD-1',
  targetTab: 'orders',
  title: 'ORD-CMD-1 - Cliente Rapido',
};

test('admin command palette mixes quick commands and entity search', () => {
  const report = buildAdminCommandPalette({
    globalSearchResults: [orderResult],
    pendingApprovalCount: 2,
    pendingConflictCount: 1,
    query: 'ord-cmd',
  });

  assert.equal(report.summary.entityCount, 1);
  assert.equal(report.items[0].action, 'open_entity');
  assert.equal(report.items[0].entityId, 'ORD-CMD-1');
});

test('admin command palette explains disabled feature flagged commands', () => {
  const report = buildAdminCommandPalette({
    featureFlags: { snapshots: false },
    query: 'snapshot',
  });
  const snapshotCommand = report.items.find((item) => item.action === 'generate_snapshot');

  assert.equal(snapshotCommand?.disabled, true);
  assert.match(snapshotCommand?.reason ?? '', /Snapshots desactivados/);
});
