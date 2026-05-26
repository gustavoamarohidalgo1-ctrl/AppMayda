import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { StoredAdminBackupRecord } from '../packages/shared/src/services/adminBackupService';
import type { AuditEvent } from '../packages/shared/src/services/auditService';
import type { SavedOrder } from '../packages/shared/src/services/orderService';
import type { AdminBackupPayload, AdminBackupSummary } from '../packages/shared/src/utils/adminBackup';
import type { AppErrorEvent } from '../packages/shared/src/utils/errorMonitoring';
import {
  applyLocalPrivacyRetention,
  createPrivacySafeAdminReportSnapshot,
  maskPhoneNumber,
} from '../packages/shared/src/utils/privacyRetention';

const now = new Date('2026-05-22T12:00:00.000Z');

const baseAdminOrder: AdminOrder = {
  createdAt: '2026-01-01T08:00:00.000Z',
  customerAddress: 'Av. Principal',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-BASE',
  items: [{ price: 80, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 80,
};

const baseSavedOrder: SavedOrder = {
  createdAt: '2026-01-01T08:00:00.000Z',
  customer: {
    address: 'Av. Principal',
    addressReference: '',
    deliveryWindow: '',
    deliveryZoneId: 'default',
    name: 'Cliente',
    note: '',
    paymentTiming: 'now',
    phone: '987654321',
  },
  deliveryMethod: 'delivery',
  id: 'MYD-CUSTOMER',
  items: [{ price: 80, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 80,
};

const backupSummary: AdminBackupSummary = {
  auditEvents: 0,
  cashClosures: 0,
  categories: 0,
  customerProfiles: 0,
  orders: 0,
  products: 0,
  stockMovements: 0,
};

const backupPayload: AdminBackupPayload = {
  auditEvents: [],
  cashClosures: [],
  categories: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  customerProfiles: {},
  orders: [],
  products: [],
  schemaVersion: 2,
  source: 'appmayda-admin',
  stockMovements: [],
  summary: backupSummary,
};

const backupRecord = (id: string, createdAt: string): StoredAdminBackupRecord => ({
  backup: { ...backupPayload, createdAt },
  createdAt,
  id,
  reason: 'scheduled',
  summary: backupSummary,
});

const auditEvent = (id: string, createdAt: string): AuditEvent => ({
  action: 'order_update',
  actorEmail: 'owner@appmayda.test',
  createdAt,
  detail: 'Cambio operativo',
  deviceId: 'device-1',
  entityId: 'MYD-1',
  entityType: 'order',
  id,
  riskLevel: 'normal',
});

const appErrorEvent = (id: string, createdAt: string): AppErrorEvent => ({
  action: 'checkout',
  appSurface: 'customer',
  appVersion: '1.0.0',
  createdAt,
  id,
  message: 'Fallo de prueba',
  screen: 'checkout',
  severity: 'error',
});

test('privacy retention redacts old proofs and prunes old local records safely', () => {
  const result = applyLocalPrivacyRetention({
    adminOrders: [
      {
        ...baseAdminOrder,
        id: 'MYD-OLD',
        paymentProofImageUrl: 'payment-proofs/old.jpg',
        paymentProofSubmittedAt: '2025-09-01T08:00:00.000Z',
      },
      {
        ...baseAdminOrder,
        createdAt: '2026-05-21T08:00:00.000Z',
        id: 'MYD-NEW',
        paymentProofImageUrl: 'payment-proofs/new.jpg',
        paymentProofSubmittedAt: '2026-05-21T08:00:00.000Z',
      },
    ],
    appErrorEvents: [
      appErrorEvent('err-old', '2026-01-01T08:00:00.000Z'),
      appErrorEvent('err-new', '2026-05-21T08:00:00.000Z'),
    ],
    auditEvents: [
      auditEvent('aud-old', '2024-01-01T08:00:00.000Z'),
      auditEvent('aud-new', '2026-05-21T08:00:00.000Z'),
    ],
    backupRecords: [
      backupRecord('backup-recent', '2026-05-20T08:00:00.000Z'),
      backupRecord('backup-preserved', '2025-12-04T08:00:00.000Z'),
      backupRecord('backup-removed-1', '2025-12-03T08:00:00.000Z'),
      backupRecord('backup-removed-2', '2025-12-02T08:00:00.000Z'),
    ],
    customerOrders: [
      {
        ...baseSavedOrder,
        paymentProofFileName: 'old.jpg',
        paymentProofImageUrl: 'payment-proofs/customer-old.jpg',
        paymentProofLocalUri: 'file:///old.jpg',
        paymentProofMimeType: 'image/jpeg',
        paymentProofSubmittedAt: '2025-09-01T08:00:00.000Z',
        paymentProofUploadStatus: 'uploaded',
      },
    ],
    now,
    policy: {
      appErrorDays: 30,
      auditDays: 365,
      backupDays: 45,
      localBackupMinimum: 2,
      paymentHistoryDays: 365,
      paymentProofDays: 180,
    },
  });

  assert.equal(result.summary.adminOrderProofsRedacted, 1);
  assert.equal(result.summary.customerOrderProofsRedacted, 1);
  assert.equal(result.summary.appErrorEventsRemoved, 1);
  assert.equal(result.summary.auditEventsRemoved, 1);
  assert.equal(result.summary.backupsRemoved, 2);
  assert.equal(result.adminOrders.find((order) => order.id === 'MYD-OLD')?.paymentProofImageUrl, undefined);
  assert.equal(result.adminOrders.find((order) => order.id === 'MYD-NEW')?.paymentProofImageUrl, 'payment-proofs/new.jpg');
  assert.equal(result.customerOrders[0].paymentProofImageUrl, undefined);
  assert.equal(result.customerOrders[0].paymentProofUploadStatus, 'uploaded');
  assert.deepEqual(result.backupRecords.map((record) => record.id), ['backup-recent', 'backup-preserved']);
  assert.deepEqual(result.appErrorEvents.map((event) => event.id), ['err-new']);
  assert.deepEqual(result.auditEvents.map((event) => event.id), ['aud-new']);
});

test('privacy-safe report snapshots mask customer phone numbers', () => {
  const snapshot = createPrivacySafeAdminReportSnapshot({
    accountingMonthlyReport: {
      cashFlowAfterPurchases: 0,
      expenseByCategory: [],
      expenseByPaymentMethod: [],
      grossProfit: 0,
      merchandiseCost: 0,
      monthKey: '2026-05',
      netProfit: 0,
      operatingExpenses: 0,
      orderCount: 0,
      paidPurchases: 0,
      purchaseCount: 0,
      sales: 0,
    },
    averageTicket: 80,
    calendar: [],
    cashVsPurchases: {
      expectedCash: 0,
      netCashAfterPurchases: 0,
      paidPurchases: 0,
      pendingCashOrders: 0,
      receivedPurchaseCount: 0,
    },
    estimatedProfit: 0,
    grossProfit: 0,
    lowMarginProducts: [],
    marginRate: 0,
    merchandiseCost: 0,
    netProfit: 0,
    operatingExpenses: 0,
    orderProfits: [],
    orders: [
      {
        createdAt: '2026-05-22T08:00:00.000Z',
        customerAddress: 'Av. Principal',
        customerName: 'Cliente',
        customerPhone: '987654321',
        id: 'MYD-1',
        items: [],
        paymentMethod: 'Yape',
        paymentStatus: 'verified',
        status: 'delivered',
        total: 80,
      },
    ],
    periodSummaries: [],
    products: [],
    totalSales: 80,
  });

  assert.equal(maskPhoneNumber('987 654 321'), '******321');
  assert.equal(snapshot.orders[0].customerPhone, '******321');
});
