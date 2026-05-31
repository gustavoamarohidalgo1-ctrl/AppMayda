import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  CriticalApprovalRequest,
  OrderClaim,
  Product,
} from '../packages/shared/src/admin';
import type { OutboxEntry } from '../packages/shared/src/sync';
import type { BusinessObservabilitySignal } from '../packages/shared/src/utils/businessObservability';
import { buildInternalNotificationCenter } from '../packages/shared/src/utils/internalNotifications';

const order: AdminOrder = {
  createdAt: '2026-05-29T08:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '999888777',
  deliveryMethod: 'delivery',
  id: 'MYD-NOTIF-1',
  items: [],
  paymentMethod: 'Yape',
  paymentStatus: 'review_required',
  status: 'pending',
  total: 42,
};

const approvalRequest: CriticalApprovalRequest = {
  createdAt: '2026-05-29T08:10:00.000Z',
  id: 'approval-1',
  reason: 'Cambio sensible',
  requestedBy: 'seller@appmayda.test',
  requestedRole: 'seller',
  requirement: {
    action: 'price_change_large',
    detail: 'Leche 5 -> 7',
    message: 'Requiere aprobacion',
    minimumReasonLength: 12,
    requiresOwner: true,
    requiresReason: true,
    requiresStrongConfirmation: true,
    riskLevel: 'high',
    title: 'Aprobar precio',
  },
  status: 'pending_owner',
  targetId: 'prd-leche',
};

const claim: OrderClaim = {
  createdAt: '2026-05-29T08:20:00.000Z',
  customerName: 'Cliente',
  customerPhone: '999888777',
  id: 'claim-1',
  impact: { cash: 'none', customer: 'customer_follow_up', stock: 'none', summary: 'Falta item' },
  orderId: order.id,
  reason: 'missing_item',
  status: 'open',
  total: 42,
  updatedAt: '2026-05-29T08:20:00.000Z',
};

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  description: 'Leche',
  id: 'prd-leche',
  imageUrl: 'https://example.com/leche.jpg',
  minStock: 2,
  name: 'Leche',
  price: 6,
  stock: 0,
  unit: 'unidad',
  updatedAt: '2026-05-29T08:30:00.000Z',
};

const outboxEntry: OutboxEntry = {
  actionType: 'admin_stock_adjustment',
  attemptCount: 2,
  conflictReason: 'Stock remoto cambio antes de aplicar local.',
  createdAt: '2026-05-29T08:40:00.000Z',
  entityId: 'prd-leche',
  id: 'outbox-1',
  nextAttemptAt: '2026-05-29T08:45:00.000Z',
  payload: {},
  priority: 'high',
  status: 'conflict',
  updatedAt: '2026-05-29T08:45:00.000Z',
};

const observabilitySignal: BusinessObservabilitySignal = {
  ageMinutes: 120,
  createdAt: '2026-05-29T07:00:00.000Z',
  detail: 'Ultimo snapshot hace 26 h.',
  entityId: 'snapshot-main',
  id: 'business-snapshot_stale-main',
  kind: 'snapshot_stale',
  severity: 'medium',
  storeId: 'main',
  title: 'Snapshot vencido',
};

test('internal notification center unifies admin events by severity and target', () => {
  const center = buildInternalNotificationCenter({
    activeCashShift: {
      businessDate: '2026-05-29',
      id: 'shift-main',
      openedAt: '2026-05-29T08:00:00.000Z',
      openedBy: 'cashier@appmayda.test',
      status: 'open',
    },
    approvalRequests: [approvalRequest],
    claims: [claim],
    now: new Date('2026-05-29T09:00:00.000Z'),
    orders: [order],
    outboxEntries: [outboxEntry],
    observabilitySignals: [observabilitySignal],
    products: [product],
  });

  assert.equal(center.summary.total, 8);
  assert.equal(center.summary.approvalPendingCount, 1);
  assert.equal(center.summary.businessObservabilityCount, 1);
  assert.equal(center.summary.claimOpenCount, 1);
  assert.equal(center.summary.paymentReviewCount, 1);
  assert.equal(center.summary.snapshotStaleCount, 1);
  assert.equal(center.summary.syncConflictCount, 1);
  assert.equal(center.notifications[0]?.severity, 'critical');
  assert.equal(center.notifications.some((notification) => notification.target === 'products'), true);
});
