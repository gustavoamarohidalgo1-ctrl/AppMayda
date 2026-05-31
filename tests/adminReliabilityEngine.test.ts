import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  AppErrorEvent,
  AuditEvent,
  CashClosure,
  OperationalEventLedgerReport,
  PaymentReconciliationReport,
  Product,
  StockMovement,
} from '../packages/shared/src/admin';
import {
  buildDataContractReport,
  buildInternalSupportCenterReport,
  buildOperationalReplayReport,
  buildReleaseGateReport,
  buildRoleChangeSimulationReport,
  buildSafeDebugBundle,
  buildSyntheticMonitoringReport,
  buildTeamTrainingReport,
  createAdminReliabilitySnapshot,
} from '../packages/shared/src/utils/adminReliabilityEngine';

const now = new Date('2026-05-30T12:00:00.000Z');

const order: AdminOrder = {
  createdAt: '2026-05-30T10:00:00.000Z',
  customerAddress: 'Av 1',
  customerName: 'Rosa Cliente',
  customerPhone: '999111222',
  deliveryMethod: 'delivery',
  id: 'ord-1',
  items: [{ price: 20, productId: 'prd-1', productName: 'Aceite', quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'ready',
  total: 40,
};

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 25,
  description: 'Aceite',
  id: 'prd-1',
  imageUrl: 'https://example.com/aceite.png',
  name: 'Aceite',
  price: 20,
  stock: 3,
  unit: 'und',
};

const cashClosure: CashClosure = {
  businessDate: '2026-05-30',
  closedAt: now.toISOString(),
  countedTotal: 80,
  difference: 20,
  expectedTotal: 50,
  id: 'cash-2026-05-30',
  notes: '',
  payments: [],
};

const stockMovement: StockMovement = {
  createdAt: now.toISOString(),
  id: 'mov-1',
  nextStock: -1,
  previousStock: 5,
  productId: 'prd-1',
  productName: 'Aceite',
  quantity: -7,
  reason: 'Venta ord-1',
  type: 'sale',
};

const paymentReport: PaymentReconciliationReport = {
  dailySummaries: [],
  duplicateOperationCount: 1,
  duplicateProofCount: 0,
  issueCount: 1,
  issues: [{
    detail: 'Operacion duplicada con otro pedido.',
    id: 'issue-1',
    method: 'Yape',
    orderId: 'ord-1',
    recommendedStatus: 'review_required',
    relatedOrderIds: ['ord-1', 'ord-2'],
    severity: 'high',
    title: 'Operacion duplicada',
    type: 'duplicate_operation_number',
  }],
  issuesByOrderId: {},
  needsReviewCount: 1,
  pendingDigitalAmount: 40,
  reviewedAmount: 0,
};

const appError: AppErrorEvent = {
  action: 'render_order',
  appSurface: 'admin',
  appVersion: '1.0.0',
  createdAt: now.toISOString(),
  entityId: 'ord-1',
  entityType: 'order',
  id: 'err-1',
  message: 'Fallo pedido ord-1 de 999111222 https://private.example/proof.png',
  screen: 'Orders',
  severity: 'fatal',
};

test('data contract engine validates orders products cash stock and RPC payloads at runtime', () => {
  const report = buildDataContractReport({
    cashClosures: [cashClosure],
    now,
    orders: [{ ...order, paymentOperationNumber: undefined, paymentProofImageUrl: undefined }],
    products: [product],
    rpcPayloads: [{
      action: 'change_order_status',
      body: { order_id: 'ord-1', next_status: '' },
      id: 'rpc-1',
      requiredFields: ['order_id', 'next_status'],
    }],
    stockMovements: [stockMovement],
  });

  assert.equal(report.tone, 'red');
  assert.equal(report.summary.errorCount >= 3, true);
  assert.equal(report.summary.paymentIssueCount >= 1, true);
  assert.equal(report.summary.rpcPayloadIssueCount, 1);
  assert.equal(report.summary.stockMovementIssueCount >= 1, true);
});

test('operational replay reconstructs one entity from the ledger', () => {
  const ledger: OperationalEventLedgerReport = {
    events: [
      {
        actor: 'system',
        consistencyStatus: 'ok',
        detail: 'Pedido creado',
        entityId: 'ord-1',
        entityType: 'order',
        id: 'evt-1',
        kind: 'order_created',
        occurredAt: '2026-05-30T10:00:00.000Z',
        relatedOrderId: 'ord-1',
        source: 'orders',
        title: 'Pedido creado ord-1',
        version: 1,
      },
      {
        actor: 'system',
        consistencyIssue: 'Stock descontado sin pedido relacionado.',
        consistencyStatus: 'warning',
        detail: 'Stock descontado',
        entityId: 'prd-1',
        entityType: 'stock',
        id: 'evt-2',
        kind: 'stock_deducted',
        occurredAt: '2026-05-30T10:05:00.000Z',
        relatedOrderId: 'ord-1',
        source: 'stock_movements',
        title: 'Stock descontado Aceite',
        version: 2,
      },
    ],
    generatedAt: now.toISOString(),
    inconsistencies: [],
    summary: {
      brokenCount: 0,
      cashClosedCount: 0,
      claimOpenedCount: 0,
      eventCount: 2,
      latestVersion: 2,
      orderCreatedCount: 1,
      paymentValidatedCount: 0,
      purchaseReceivedCount: 0,
      refundApprovedCount: 0,
      stockDeductedCount: 1,
      warningCount: 1,
    },
  };
  const replay = buildOperationalReplayReport({
    entityId: 'ord-1',
    entityType: 'order',
    ledgerReport: ledger,
    now,
  });

  assert.equal(replay.summary.eventCount, 2);
  assert.equal(replay.summary.warningCount, 1);
  assert.equal(replay.tone, 'yellow');
});

test('role simulation shows permissions tabs and sensitive fields before changing access', () => {
  const report = buildRoleChangeSimulationReport({
    currentRole: 'cashier',
    now,
    storeId: 'Central',
    targetRole: 'owner',
    userEmail: 'caja@mayda.local',
  });

  assert.equal(report.storeId, 'central');
  assert.equal(report.summary.risk, 'red');
  assert.equal(report.wouldGain.some((line) => line.key === 'team.manage'), true);
  assert.equal(report.summary.sensitiveFieldCount > 0, true);
});

test('internal support center converts incidents into one actionable queue', () => {
  const report = buildInternalSupportCenterReport({
    appErrorEvents: [appError],
    cashClosures: [cashClosure],
    claims: [{
      createdAt: now.toISOString(),
      customerName: 'Rosa Cliente',
      customerPhone: '999111222',
      id: 'claim-1',
      orderId: 'ord-1',
      reason: 'payment_issue',
      status: 'open',
      total: 40,
    }],
    now,
    outboxEntries: [{
      actionType: 'admin_payment_status_change',
      attemptCount: 2,
      createdAt: now.toISOString(),
      entityId: 'ord-1',
      id: 'outbox-1',
      lastError: 'network',
      nextAttemptAt: now.toISOString(),
      payload: {},
      priority: 'high',
      status: 'failed',
      updatedAt: now.toISOString(),
    }],
    paymentReconciliationReport: paymentReport,
    stockMovements: [stockMovement],
  });

  assert.equal(report.summary.totalCases >= 6, true);
  assert.equal(report.summary.criticalCount >= 2, true);
  assert.equal(report.summary.paymentCaseCount, 1);
  assert.equal(report.cases[0]?.status, 'open');
});

test('safe debug bundle redacts customer and payment evidence details', () => {
  const auditEvent: AuditEvent = {
    action: 'admin_login',
    actorEmail: 'owner@example.com',
    createdAt: now.toISOString(),
    detail: 'Login',
    deviceId: 'device-1',
    entityId: '999111222',
    entityType: 'admin_user',
    id: 'audit-1',
    riskLevel: 'normal',
  };
  const bundle = buildSafeDebugBundle({
    appErrorEvents: [appError],
    appSurface: 'admin',
    appVersion: '1.0.0',
    auditEvents: [auditEvent],
    featureFlags: { ownerCopilot: true },
    now,
    orders: [order],
    outboxEntries: [],
    products: [product],
    role: 'owner',
    storeId: 'Central',
    teamMembers: [{ createdAt: now.toISOString(), email: 'owner@example.com', role: 'owner' }],
  });

  assert.equal(bundle.metadata.storeId, 'central');
  assert.equal(bundle.redaction.maskedPhoneCount, 1);
  assert.doesNotMatch(bundle.sections.appErrors[0]?.message ?? '', /999111222|https:\/\//);
  assert.equal(bundle.sections.recentAudit[0]?.actorEmail, 'ow***@example.com');
});

test('synthetic monitoring, release gates, training and snapshots summarize readiness', () => {
  const synthetic = buildSyntheticMonitoringReport({
    now,
    probeResults: [
      { detail: 'Catalogo cargo', key: 'catalog_load', latencyMs: 120, ranAt: now.toISOString(), status: 'ok' },
      { detail: 'Login admin fallo', key: 'admin_login', latencyMs: 500, ranAt: now.toISOString(), status: 'failed' },
    ],
  });
  const gate = buildReleaseGateReport({
    checks: [
      { detail: '293 domain tests', key: 'domain_tests', status: 'passed' },
      { detail: '13 web e2e', key: 'web_e2e', status: 'passed' },
      { detail: 'Env OK', key: 'env', status: 'passed' },
      { detail: 'Assets OK', key: 'assets', status: 'passed' },
      { detail: 'Sin crashes criticos', key: 'crash_free', status: 'passed' },
      { detail: 'Evidencia pendiente en Android fisico', key: 'mobile_evidence', status: 'review' },
      { detail: 'Maestro pendiente en Android fisico', key: 'mobile_e2e', status: 'review' },
    ],
    currentExpoVersion: '~54.0.33',
    expectedMigrationVersion: '047',
    latestMigrationVersion: '047',
    now,
    platform: 'android',
  });
  const training = buildTeamTrainingReport({
    completedStepIds: ['cashier-payments'],
    now,
    role: 'cashier',
  });
  const snapshot = createAdminReliabilitySnapshot({
    kind: 'synthetic_monitoring',
    report: synthetic,
    storeId: 'Central',
  });

  assert.equal(synthetic.tone, 'red');
  assert.equal(gate.tone, 'yellow');
  assert.equal(gate.summary.readyToRelease, false);
  assert.equal(training.summary.completedCount, 1);
  assert.equal(snapshot.storeId, 'central');
  assert.equal(snapshot.items.length, 6);
});
