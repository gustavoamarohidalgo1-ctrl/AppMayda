import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrderStatusHistoryEvent } from '../packages/shared/src/services/adminOrderService';
import type { AuditEvent, CriticalAuditEvent } from '../packages/shared/src/services/auditService';
import type { CriticalApprovalRequest } from '../packages/shared/src/utils/approvalWorkflow';
import { buildEntityTimeline } from '../packages/shared/src/utils/entityTimeline';

const auditEvent: AuditEvent = {
  action: 'order_note_update',
  actorEmail: 'ventas@mayda.local',
  createdAt: '2026-05-30T10:00:00.000Z',
  detail: 'Nota interna actualizada',
  deviceId: 'dev-test',
  entityId: 'ORD-TL-1',
  entityType: 'order',
  id: 'audit-timeline',
  metadata: {
    after_data: { internal_note: 'Llamar al cliente' },
    before_data: { internal_note: '' },
    changed_fields: ['internal_note'],
  },
  riskLevel: 'normal',
};

const criticalAuditEvent: CriticalAuditEvent = {
  ...auditEvent,
  action: 'order_cancel',
  createdAt: '2026-05-30T10:05:00.000Z',
  detail: 'Cancelacion sensible',
  id: 'critical-timeline',
  riskLevel: 'high',
  sourceAuditEventId: auditEvent.id,
};

const approvalRequest: CriticalApprovalRequest = {
  approvedAt: '2026-05-30T10:04:00.000Z',
  approvedBy: 'dueno@mayda.local',
  createdAt: '2026-05-30T10:03:00.000Z',
  id: 'approval-timeline',
  reason: 'Cliente pidio cancelar despues del pago.',
  requestedBy: 'ventas@mayda.local',
  requestedRole: 'seller',
  requirement: {
    action: 'order_cancel',
    detail: 'ORD-TL-1',
    message: 'Cancelar pedido sensible.',
    minimumReasonLength: 12,
    requiresOwner: true,
    requiresReason: true,
    requiresStrongConfirmation: true,
    riskLevel: 'high',
    title: 'Aprobar cancelacion',
  },
  status: 'approved',
  targetId: 'ORD-TL-1',
};

const statusHistory: AdminOrderStatusHistoryEvent = {
  actorEmail: 'ventas@mayda.local',
  changedAt: '2026-05-30T09:30:00.000Z',
  id: 'status-timeline',
  nextStatus: 'confirmed',
  orderId: 'ORD-TL-1',
  previousStatus: 'pending',
  source: 'admin_rpc',
};

test('entity timeline merges audit approval and order history in descending order', () => {
  const report = buildEntityTimeline({
    approvalRequests: [approvalRequest],
    auditEvents: [auditEvent],
    criticalAuditEvents: [criticalAuditEvent],
    entityId: 'ORD-TL-1',
    entityType: 'order',
    statusHistory: [statusHistory],
  });

  assert.equal(report.summary.totalCount, 4);
  assert.equal(report.summary.approvalCount, 1);
  assert.equal(report.summary.criticalCount, 1);
  assert.equal(report.summary.changeCount >= 4, true);
  assert.equal(report.events[0].source, 'critical_audit');
  assert.equal(report.events.some((event) => event.source === 'order_status' && event.changes[0].field === 'status'), true);
  assert.equal(report.events.some((event) => event.changes.some((change) => change.field === 'internal_note')), true);
});
