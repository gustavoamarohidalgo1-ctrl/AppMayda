import assert from 'node:assert/strict';
import test from 'node:test';

import type { AuditEvent, CashClosure, StockMovement } from '../packages/shared/src/admin';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';
import { buildOwnerDecisionBookReport } from '../packages/shared/src/utils/ownerDecisionBook';

const now = new Date('2026-05-28T12:00:00.000Z');

const auditEvents: AuditEvent[] = [
  {
    action: 'promotion_approved',
    actorEmail: 'dueno@mayda.local',
    createdAt: '2026-05-28T10:00:00.000Z',
    detail: 'Promo 2x1 aprobada con margen protegido.',
    deviceId: 'dev-1',
    entityId: 'promo-1',
    entityType: 'promotion',
    id: 'audit-promo',
    riskLevel: 'high',
  },
  {
    action: 'admin_role_changed',
    actorEmail: 'dueno@mayda.local',
    createdAt: '2026-05-27T10:00:00.000Z',
    detail: 'Cambio de rol a cajero.',
    deviceId: 'dev-1',
    entityId: 'caja@mayda.local',
    entityType: 'admin_user',
    id: 'audit-role',
    riskLevel: 'high',
  },
];

const cashClosure: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: '2026-05-28T11:00:00.000Z',
  closedBy: 'caja@mayda.local',
  countedTotal: 90,
  difference: -12,
  differenceReason: 'Falta comprobante fisico.',
  expectedTotal: 102,
  id: 'cash-decision',
  notes: '',
  payments: [{ countedTotal: 90, difference: -12, expectedTotal: 102, method: 'Yape' }],
};

const purchase: PurchaseEntry = {
  approvalStatus: 'approved',
  approvedAt: '2026-05-28T09:00:00.000Z',
  approvedBy: 'dueno@mayda.local',
  clientActionId: 'purchase-decision-action',
  createdAt: '2026-05-28T08:00:00.000Z',
  id: 'purchase-decision',
  note: 'Compra fuerte para campana.',
  productId: 'prd-1',
  productName: 'Producto',
  quantity: 40,
  status: 'pending',
  supplierName: 'Proveedor',
  unitCost: 12,
};

const stockMovement: StockMovement = {
  createdAt: '2026-05-28T07:00:00.000Z',
  id: 'stock-decision',
  nextStock: 8,
  previousStock: 12,
  productId: 'prd-1',
  productName: 'Producto',
  quantity: -4,
  reason: 'Merma por vencimiento',
  storeId: 'main',
  type: 'adjustment',
};

test('owner decision book records critical decisions with impact and outcomes', () => {
  const report = buildOwnerDecisionBookReport({
    auditEvents,
    cashClosures: [cashClosure],
    now,
    purchases: [purchase],
    stockMovements: [stockMovement],
  });

  assert.equal(report.summary.decisionCount, 5);
  assert.equal(report.summary.promotionDecisionCount, 1);
  assert.equal(report.summary.riskDecisionCount >= 2, true);
  assert.equal(report.summary.financialImpact >= 496, true);
  assert.equal(report.decisions.some((decision) => decision.decisionType === 'large_purchase'), true);
  assert.equal(report.decisions.some((decision) => decision.outcomeStatus === 'watching'), true);
});
