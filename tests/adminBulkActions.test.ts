import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyAdminUndoAction,
  buildAdminBulkActionPreview,
  createAdminUndoAction,
  isAdminBulkActionConfirmationValid,
  isAdminUndoActionAvailable,
  refreshAdminUndoActionStatus,
} from '../packages/shared/src/utils/adminBulkActions';

const now = new Date('2026-05-30T12:00:00.000Z');

test('bulk actions require strong confirmation for risky mass changes', () => {
  const preview = buildAdminBulkActionPreview({
    actionType: 'archive_products',
    entityIds: ['prd-1', 'prd-2', 'prd-2'],
    entityType: 'product',
    now,
  });

  assert.equal(preview.entityCount, 2);
  assert.equal(preview.risk, 'high');
  assert.equal(preview.confirmationRequired, true);
  assert.equal(isAdminBulkActionConfirmationValid(preview, 'archivar 2 productos'), true);
  assert.equal(isAdminBulkActionConfirmationValid(preview, 'archivar'), false);
});

test('undo window expires risky action rollback payloads', () => {
  const undoAction = createAdminUndoAction({
    actionType: 'product_price_change',
    actorEmail: 'dueno@mayda.local',
    entityId: 'prd-1',
    entityType: 'product',
    now,
    rollbackPayload: { price: 10 },
    windowMinutes: 2,
  });

  assert.equal(isAdminUndoActionAvailable(undoAction, new Date('2026-05-30T12:01:00.000Z')), true);
  assert.equal(applyAdminUndoAction(undoAction, new Date('2026-05-30T12:01:00.000Z')).status, 'applied');
  assert.equal(refreshAdminUndoActionStatus(undoAction, new Date('2026-05-30T12:03:00.000Z')).status, 'expired');
});
