import assert from 'node:assert/strict';
import test from 'node:test';

import {
  approveCriticalApprovalRequest,
  buildCriticalApprovalRequirement,
  createCriticalApprovalRequest,
  rejectCriticalApprovalRequest,
  shouldRequireCashDifferenceApproval,
  shouldRequireLargeDiscountApproval,
  shouldRequireLargeStockAdjustmentApproval,
  shouldRequireLargePriceChangeApproval,
  validateCriticalApprovalReason,
} from '../packages/shared/src/utils/approvalWorkflow';
import {
  buildStrongConfirmationPhrase,
} from '../packages/shared/src/utils/adminOperationalSecurity';

test('approval workflow flags large price changes and cash differences', () => {
  assert.equal(shouldRequireLargePriceChangeApproval(10, 11.49), false);
  assert.equal(shouldRequireLargePriceChangeApproval(10, 11.5), true);
  assert.equal(shouldRequireCashDifferenceApproval(0), false);
  assert.equal(shouldRequireCashDifferenceApproval(-0.5), true);
  assert.equal(shouldRequireLargeStockAdjustmentApproval(100, 124), false);
  assert.equal(shouldRequireLargeStockAdjustmentApproval(100, 125), true);
  assert.equal(shouldRequireLargeStockAdjustmentApproval(20, 10), true);
  assert.equal(shouldRequireLargeDiscountApproval({ discountAmount: 10, subtotal: 100 }), false);
  assert.equal(shouldRequireLargeDiscountApproval({ discountAmount: 13, subtotal: 100 }), true);
  assert.equal(shouldRequireLargeDiscountApproval({ discountAmount: 25, subtotal: 500 }), true);
});

test('critical approvals describe owner-gated actions', () => {
  const refund = buildCriticalApprovalRequirement({
    action: 'refund_payment',
    amount: 45,
    targetLabel: 'MYD-100',
  });
  const priceChange = buildCriticalApprovalRequirement({
    action: 'price_change_large',
    currentLabel: 'S/ 10.00',
    nextLabel: 'S/ 14.00',
    targetLabel: 'Arroz',
  });

  assert.equal(refund.requiresOwner, true);
  assert.equal(refund.requiresStrongConfirmation, true);
  assert.equal(priceChange.riskLevel, 'high');
  assert.equal(priceChange.requiresReason, true);
  assert.equal(buildStrongConfirmationPhrase('approve_payment_refund', 'MYD-100'), 'APROBAR REEMBOLSO MYD-100');
  assert.equal(buildStrongConfirmationPhrase('approve_price_change', 'Arroz'), 'APROBAR PRECIO Arroz');
  assert.equal(buildStrongConfirmationPhrase('approve_stock_adjustment', 'Arroz'), 'APROBAR STOCK Arroz');
});

test('granular approvals cover discounts permissions feature flags and store transfers', () => {
  const discount = buildCriticalApprovalRequirement({
    action: 'discount_large',
    amount: 25,
    targetLabel: 'Promo arroz',
  });
  const permission = buildCriticalApprovalRequirement({
    action: 'permission_override',
    currentLabel: 'sin costo',
    nextLabel: 'ver costo',
    targetLabel: 'seller@mayda.test',
  });
  const featureFlag = buildCriticalApprovalRequirement({
    action: 'feature_flag_change',
    currentLabel: 'apagado',
    nextLabel: 'encendido',
    targetLabel: 'WhatsApp Sur',
  });
  const transfer = buildCriticalApprovalRequirement({
    action: 'store_transfer',
    amount: 4,
    targetLabel: 'Arroz main -> sur',
  });

  assert.equal(discount.title, 'Aprobar descuento alto');
  assert.equal(permission.title, 'Aprobar permiso granular');
  assert.equal(featureFlag.title, 'Aprobar feature flag');
  assert.equal(transfer.title, 'Aprobar transferencia');
  assert.equal(permission.requiresOwner, true);
});

test('critical approval requests block weak reasons and become owner approved', () => {
  const requirement = buildCriticalApprovalRequirement({
    action: 'backup_restore',
    targetLabel: 'Respaldo completo',
  });
  const blocked = createCriticalApprovalRequest({
    createdAt: '2026-05-27T10:00:00.000Z',
    reason: 'urgente',
    requestedBy: 'seller@mayda.test',
    requestedRole: 'seller',
    requirement,
    targetId: 'backup',
  });
  const pending = createCriticalApprovalRequest({
    createdAt: '2026-05-27T10:01:00.000Z',
    evidence: {
      action: 'backup_restore',
      entityType: 'report',
      screen: 'backup',
    },
    reason: 'Recuperacion por respaldo validado',
    requestedBy: 'seller@mayda.test',
    requestedRole: 'seller',
    requirement,
    targetId: 'backup',
  });
  const approved = approveCriticalApprovalRequest({
    approvedAt: '2026-05-27T10:02:00.000Z',
    approvedBy: 'owner@mayda.test',
    request: pending,
  });
  const rejected = rejectCriticalApprovalRequest({
    rejectedAt: '2026-05-27T10:03:00.000Z',
    rejectedBy: 'owner@mayda.test',
    request: pending,
  });

  assert.equal(validateCriticalApprovalReason('motivo valido'), true);
  assert.equal(blocked.status, 'blocked');
  assert.equal(pending.status, 'pending_owner');
  assert.equal(pending.evidence?.action, 'backup_restore');
  assert.equal(approved.status, 'approved');
  assert.equal(approved.approvedBy, 'owner@mayda.test');
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.rejectedBy, 'owner@mayda.test');
});
