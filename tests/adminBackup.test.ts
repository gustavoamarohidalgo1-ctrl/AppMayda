import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { AuditEvent } from '../packages/shared/src/services/auditService';
import type { CashClosure } from '../packages/shared/src/services/cashCloseService';
import type { CustomerProfile } from '../packages/shared/src/services/customerProfileService';
import type { StockMovement } from '../packages/shared/src/services/inventoryService';
import type { Category, Product } from '../packages/shared/src/types/shop';
import {
  createAdminBackupJson,
  createAdminBackupPayload,
  createCatalogRestorePreview,
  createStockMovementsCsv,
  parseAdminBackupJson,
  runAdminBackupRecoveryDrill,
  shouldCreateAutomaticAdminBackup,
  validateAdminBackupPayload,
} from '../packages/shared/src/utils/adminBackup';

const categories: Category[] = [{ accent: '#0f766e', id: 'groceries', name: 'Abarrotes' }];
const products: Product[] = [
  {
    active: true,
    categoryId: 'groceries',
    description: 'Producto listo para venta',
    id: 'prd-1',
    imageUrl: 'https://example.com/product.jpg',
    name: 'Arroz familiar',
    price: 12,
    stock: 8,
    unit: 'bolsa',
  },
];
const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-21T10:00:00.000Z',
    customerAddress: 'Av. Principal',
    customerName: 'Cliente',
    customerPhone: '987654321',
    deliveryMethod: 'delivery',
    id: 'MYD-1',
    items: [{ price: 12, productId: 'prd-1', productName: 'Arroz familiar', quantity: 1 }],
    paymentMethod: 'Yape',
    paymentStatus: 'pending',
    status: 'pending',
    total: 12,
  },
];
const customerProfiles: Record<string, CustomerProfile> = {
  '987654321': { note: 'Cliente frecuente', phone: '987654321', updatedAt: '2026-05-21T10:00:00.000Z' },
};
const stockMovements: StockMovement[] = [
  {
    createdAt: '2026-05-21T10:00:00.000Z',
    id: 'mov-1',
    nextStock: 8,
    previousStock: 10,
    productId: 'prd-1',
    productName: 'Arroz familiar',
    quantity: -2,
    reason: 'Venta',
    type: 'sale',
  },
];
const auditEvents: AuditEvent[] = [
  {
    action: 'product_updated',
    actorEmail: 'dueno@mayda.local',
    createdAt: '2026-05-21T10:00:00.000Z',
    detail: 'Arroz familiar',
    deviceId: 'dev-test',
    entityId: 'prd-1',
    entityType: 'product',
    id: 'aud-1',
    riskLevel: 'normal',
  },
];
const cashClosures: CashClosure[] = [
  {
    businessDate: '2026-05-21',
    closedAt: '2026-05-21T23:00:00.000Z',
    countedTotal: 12,
    difference: 0,
    expectedTotal: 12,
    id: 'cash-2026-05-21',
    notes: '',
    payments: [{ countedTotal: 12, difference: 0, expectedTotal: 12, method: 'Yape' }],
  },
];

test('admin backup exports all critical business datasets', () => {
  const payload = createAdminBackupPayload({
    auditEvents,
    cashClosures,
    categories,
    createdAt: '2026-05-21T10:00:00.000Z',
    customerProfiles,
    orders,
    products,
    stockMovements,
  });

  assert.equal(payload.summary.products, 1);
  assert.equal(payload.summary.orders, 1);
  assert.equal(payload.summary.customerProfiles, 1);
  assert.equal(payload.summary.stockMovements, 1);
  assert.equal(payload.summary.auditEvents, 1);
  assert.equal(payload.summary.cashClosures, 1);
  assert.equal(parseAdminBackupJson(createAdminBackupJson(payload)).valid, true);
});

test('admin backup validation rejects unsafe catalog products', () => {
  const payload = createAdminBackupPayload({
    auditEvents,
    cashClosures,
    categories,
    customerProfiles,
    orders,
    products,
    stockMovements,
  });
  const validation = validateAdminBackupPayload({
    ...payload,
    products: [{ ...products[0], price: -1 }],
  });

  assert.equal(validation.valid, false);
  assert.match(validation.errors.join(' '), /precio invalido/);
});

test('catalog restore preview shows created, updated and removed products', () => {
  const payload = createAdminBackupPayload({
    auditEvents,
    cashClosures,
    categories,
    customerProfiles,
    orders,
    products: [...products, { ...products[0], id: 'prd-2', name: 'Azucar' }],
    stockMovements,
  });
  const preview = createCatalogRestorePreview(payload, [{ ...products[0] }, { ...products[0], id: 'prd-old' }]);

  assert.equal(preview.restoredProducts, 2);
  assert.equal(preview.updatedProducts, 1);
  assert.equal(preview.createdProducts, 1);
  assert.equal(preview.removedProducts, 1);
});

test('stock movement CSV includes recovery-friendly history columns', () => {
  const csv = createStockMovementsCsv(stockMovements);

  assert.match(csv, /previousStock/);
  assert.match(csv, /nextStock/);
  assert.match(csv, /"Arroz familiar"/);
});

test('automatic backup cadence creates a daily recovery point only when stale', () => {
  const now = new Date('2026-05-22T10:00:00.000Z');
  const recentRecord = {
    backup: createAdminBackupPayload({
      auditEvents,
      cashClosures,
      categories,
      createdAt: '2026-05-22T09:00:00.000Z',
      customerProfiles,
      orders,
      products,
      stockMovements,
    }),
    createdAt: '2026-05-22T09:00:00.000Z',
    id: 'backup-recent',
    reason: 'automatic_daily_snapshot',
    summary: {
      auditEvents: 1,
      cashClosures: 1,
      categories: 1,
      customerProfiles: 1,
      orders: 1,
      products: 1,
      stockMovements: 1,
    },
  };

  assert.equal(shouldCreateAutomaticAdminBackup([], now), true);
  assert.equal(shouldCreateAutomaticAdminBackup([recentRecord], now), false);
  assert.equal(
    shouldCreateAutomaticAdminBackup(
      [{ ...recentRecord, createdAt: '2026-05-20T09:00:00.000Z' }],
      now,
    ),
    true,
  );
});

test('recovery drill simulates restore impact and blocks corrupt backups', () => {
  const payload = createAdminBackupPayload({
    auditEvents,
    cashClosures,
    categories,
    createdAt: '2026-05-22T10:00:00.000Z',
    customerProfiles,
    orders,
    products: [...products, { ...products[0], id: 'prd-2', name: 'Azucar' }],
    stockMovements,
  });
  const report = runAdminBackupRecoveryDrill({
    backup: payload,
    checkedAt: '2026-05-22T11:00:00.000Z',
    currentState: {
      auditEvents: [],
      cashClosures: [],
      categories,
      customerProfiles: {},
      orders: [],
      products,
      stockMovements: [],
    },
    minimumCriticalCounts: {
      cash: 1,
      customers: 1,
      orders: 1,
      payments: 1,
      products: 1,
      stock: 1,
    },
  });

  assert.equal(report.canRestore, true);
  assert.equal(report.criticalReadiness.every((line) => line.ready), true);
  assert.equal(report.datasets.find((dataset) => dataset.dataset === 'products')?.willCreate, 1);
  assert.equal(report.datasets.find((dataset) => dataset.dataset === 'products')?.willUpdate, 1);

  const corruptReport = runAdminBackupRecoveryDrill({
    backup: {
      ...payload,
      summary: { ...payload.summary, products: 999 },
    },
  });

  assert.equal(corruptReport.canRestore, false);
  assert.match(corruptReport.errors.map((error) => error.message).join(' '), /Resumen inconsistente/);
});

test('recovery drill blocks staging-style restore when critical datasets are missing', () => {
  const payload = createAdminBackupPayload({
    auditEvents,
    cashClosures: [],
    categories,
    customerProfiles: {},
    orders: [],
    products,
    stockMovements: [],
  });
  const report = runAdminBackupRecoveryDrill({
    backup: payload,
    minimumCriticalCounts: {
      cash: 1,
      customers: 1,
      orders: 1,
      payments: 1,
      products: 1,
      stock: 1,
    },
  });

  assert.equal(report.canRestore, false);
  assert.equal(report.criticalReadiness.find((line) => line.dataset === 'products')?.ready, true);
  assert.equal(report.criticalReadiness.find((line) => line.dataset === 'orders')?.ready, false);
  assert.match(report.errors.map((error) => error.message).join(' '), /Dataset critico pedidos/);
});
