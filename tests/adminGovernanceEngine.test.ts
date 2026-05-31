import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { CashClosure } from '../packages/shared/src/services/cashCloseService';
import type { StockMovement } from '../packages/shared/src/services/inventoryService';
import type { Product } from '../packages/shared/src/types/shop';
import type { AppErrorEvent } from '../packages/shared/src/utils/errorMonitoring';
import type { PaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import {
  buildChangeRiskReport,
  buildConfigGovernanceReport,
  buildCriticalDependencyCenterReport,
  buildEvidenceEngineReport,
  buildEvidenceRetentionReport,
  buildMajorIncidentBookReport,
  buildOperationalDebtReport,
  buildReleaseQualityControlReport,
  createAdminGovernanceSnapshot,
  type ConfigChangeRecord,
} from '../packages/shared/src/utils/adminGovernanceEngine';
import { defaultAdminRemoteConfig } from '../packages/shared/src/utils/remoteAdminConfig';

const now = new Date('2026-05-30T12:00:00.000Z');

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 0,
  description: 'Aceite',
  id: 'prd-1',
  imageUrl: 'https://example.com/aceite.png',
  name: 'Aceite',
  price: 20,
  stock: 3,
  unit: 'und',
};

const order: AdminOrder = {
  createdAt: '2026-05-25T10:00:00.000Z',
  customerAddress: 'Av 1',
  customerName: 'Rosa',
  customerPhone: '999111222',
  deliveryMethod: 'delivery',
  id: 'ord-1',
  items: [{ price: 20, productId: 'prd-1', productName: 'Aceite', quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  status: 'delivered',
  total: 40,
};

const cashClosure: CashClosure = {
  businessDate: '2026-05-30',
  closedAt: now.toISOString(),
  countedTotal: 250,
  difference: 150,
  expectedTotal: 100,
  id: 'cash-2026-05-30',
  notes: '',
  payments: [],
};

const stockMovement: StockMovement = {
  createdAt: '2026-04-01T10:00:00.000Z',
  id: 'mov-1',
  nextStock: -5,
  previousStock: 5,
  productId: 'prd-1',
  productName: 'Aceite',
  quantity: -10,
  reason: 'Ajuste sin evidencia',
  type: 'adjustment',
};

const paymentReport: PaymentReconciliationReport = {
  dailySummaries: [],
  duplicateOperationCount: 1,
  duplicateProofCount: 0,
  issueCount: 1,
  issues: [{
    detail: 'Operacion duplicada.',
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

test('configuration governance versions owner approvals and rollback candidates', () => {
  const changes: ConfigChangeRecord[] = [
    {
      area: 'pricing',
      createdAt: now.toISOString(),
      id: 'chg-margin',
      key: 'minimumMarginRate',
      nextValue: 0.12,
      previousValue: 0.22,
      reason: 'Promocion agresiva',
      requestedBy: 'seller@appmayda.test',
      status: 'pending_owner',
      storeId: 'Central',
    },
    {
      approvedAt: now.toISOString(),
      approvedBy: 'owner@appmayda.test',
      area: 'feature_flags',
      createdAt: '2026-05-29T10:00:00.000Z',
      id: 'chg-pos',
      key: 'pos_quick_sale',
      nextValue: true,
      previousValue: false,
      reason: 'Activar POS',
      requestedBy: 'owner@appmayda.test',
      status: 'approved',
      storeId: 'Central',
    },
  ];
  const report = buildConfigGovernanceReport({
    changes,
    currentConfig: defaultAdminRemoteConfig('Central'),
    now,
  });

  assert.equal(report.summary.pendingCount, 1);
  assert.equal(report.summary.highRiskPendingCount, 1);
  assert.equal(report.summary.rollbackAvailableCount, 1);
  assert.equal(report.tone, 'red');
});

test('change risk scores small-looking changes before publication', () => {
  const report = buildChangeRiskReport({
    changes: [
      {
        after: 12,
        before: 20,
        id: 'price-1',
        marginRateAfter: 0.08,
        marginRateBefore: 0.3,
        requiresApproval: true,
        title: 'Bajar precio Aceite',
        type: 'price',
        valueImpactAmount: 180,
      },
      {
        after: 'owner',
        before: 'cashier',
        id: 'role-1',
        requestedByRole: 'seller',
        requiresApproval: true,
        title: 'Subir cajero a owner',
        type: 'permission',
      },
    ],
    now,
  });

  assert.equal(report.summary.highRiskCount, 2);
  assert.equal(report.summary.blockedChangeCount, 2);
  assert.equal(report.lines[0]?.evidenceRequired.length > 0, true);
});

test('operational debt measures postponed work across catalog cash claims sync stock and reports', () => {
  const report = buildOperationalDebtReport({
    cashClosures: [],
    claims: [{ createdAt: '2026-05-25T10:00:00.000Z', status: 'open' }],
    lastReportSnapshotAt: '2026-05-20T10:00:00.000Z',
    now,
    orders: [order],
    outboxEntries: [{
      actionType: 'admin_product_patch',
      attemptCount: 1,
      createdAt: '2026-05-29T10:00:00.000Z',
      entityId: 'prd-1',
      id: 'outbox-1',
      nextAttemptAt: now.toISOString(),
      payload: {},
      priority: 'normal',
      status: 'failed',
      updatedAt: now.toISOString(),
    }],
    products: [product],
    stockMovements: [stockMovement],
  });

  assert.equal(report.lines.length >= 6, true);
  assert.equal(report.summary.totalDebtItems >= 6, true);
  assert.equal(report.tone, 'red');
});

test('major incident book captures cash gaps fake payments stock loss and app outages', () => {
  const appError: AppErrorEvent = {
    action: 'render',
    appSurface: 'admin',
    appVersion: '1.0.0',
    createdAt: now.toISOString(),
    id: 'err-1',
    message: 'Fatal crash',
    screen: 'Orders',
    severity: 'fatal',
  };
  const report = buildMajorIncidentBookReport({
    appErrorEvents: [appError],
    cashClosures: [cashClosure],
    now,
    paymentReconciliationReport: paymentReport,
    stockLossAmount: 150,
  });

  assert.equal(report.summary.totalIncidents, 4);
  assert.equal(report.summary.openCount >= 3, true);
  assert.equal(report.summary.financialImpact >= 340, true);
  assert.equal(report.tone, 'red');
});

test('evidence engine requires proof reasons approvals and photos by action', () => {
  const report = buildEvidenceEngineReport({
    cashClosures: [cashClosure],
    now,
    orders: [order],
    proposedChanges: [
      {
        after: 12,
        before: 20,
        id: 'price-1',
        requiresApproval: true,
        title: 'Bajar precio Aceite',
        type: 'price',
      },
      {
        after: 'owner',
        before: 'cashier',
        id: 'role-1',
        title: 'Cambiar rol',
        type: 'permission',
      },
    ],
    stockMovements: [stockMovement],
  });

  assert.equal(report.summary.requiredCount >= 4, true);
  assert.equal(report.summary.missingRequiredCount >= 4, true);
  assert.equal(report.tone, 'red');
});

test('release quality compares releases and dependency center separates provider risk', () => {
  const release = buildReleaseQualityControlReport({
    current: {
      appVersion: '1.1.0',
      bundleSizeKb: 1500,
      createdAt: now.toISOString(),
      criticalChangeCount: 1,
      e2ePassed: 13,
      errorCount: 9,
      migrationVersion: '048',
      performanceScore: 70,
      permissionChangeCount: 1,
    },
    now,
    previous: {
      appVersion: '1.0.0',
      bundleSizeKb: 1000,
      createdAt: '2026-05-20T10:00:00.000Z',
      criticalChangeCount: 0,
      e2ePassed: 13,
      errorCount: 2,
      migrationVersion: '047',
      performanceScore: 90,
      permissionChangeCount: 0,
    },
  });
  const dependencies = buildCriticalDependencyCenterReport({
    now,
    signals: [
      { checkedAt: now.toISOString(), detail: 'Supabase OK', key: 'supabase', latencyMs: 120, status: 'ok' },
      { checkedAt: now.toISOString(), detail: 'Storage lento', key: 'supabase_storage', latencyMs: 1500, status: 'degraded' },
      { checkedAt: now.toISOString(), detail: 'WhatsApp no abre', key: 'whatsapp', status: 'down' },
    ],
  });

  assert.equal(release.summary.releaseRisk, 'red');
  assert.equal(release.summary.regressionCount >= 3, true);
  assert.equal(dependencies.summary.downCount, 1);
  assert.equal(dependencies.tone, 'red');
});

test('evidence retention defines what to keep redact delete or review and snapshots it', () => {
  const report = buildEvidenceRetentionReport({
    now,
    policy: {
      appErrorDays: 120,
      auditDays: 90,
      backupDays: 120,
      localBackupMinimum: 1,
      paymentHistoryDays: 365,
      paymentProofDays: 400,
    },
  });
  const snapshot = createAdminGovernanceSnapshot({
    kind: 'evidence_retention',
    report,
    storeId: 'Central',
  });

  assert.equal(report.summary.reviewCount >= 3, true);
  assert.equal(report.lines.some((line) => line.risk === 'red'), true);
  assert.equal(snapshot.storeId, 'central');
  assert.equal(snapshot.items.length, report.lines.length);
});
