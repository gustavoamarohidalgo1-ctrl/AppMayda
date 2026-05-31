import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { StockMovement } from '../packages/shared/src/services/inventoryService';
import type { Product } from '../packages/shared/src/types/shop';
import {
  buildCostCenterReport,
  buildDuplicateControlReport,
  buildEmergencyModeReport,
  buildGoalsBonusReport,
  buildInventoryLedgerReport,
  buildInventoryValuationReport,
  buildProductProfitabilityReport,
  buildProjectedCashControlReport,
  createAdminFinancialControlSnapshot,
  type CashFlowCommitment,
  type CostCenterEntry,
  type InventoryLotInput,
  type TeamGoal,
} from '../packages/shared/src/utils/adminFinancialControlEngine';

const now = new Date('2026-05-30T12:00:00.000Z');

const products: Product[] = [
  {
    active: true,
    barcode: '775000001',
    categoryId: 'abarrotes',
    cost: 7,
    description: 'Aceite vegetal',
    id: 'prd-aceite',
    imageUrl: 'https://example.com/aceite.png',
    minStock: 6,
    name: 'Aceite Mayda 1L',
    price: 12,
    soldCount: 18,
    stock: 8,
    storeId: 'Central',
    unit: 'und',
  },
  {
    active: true,
    barcode: '775000001',
    categoryId: 'abarrotes',
    cost: 11,
    description: 'Aceite duplicado',
    id: 'prd-aceite-dup',
    imageUrl: 'https://example.com/aceite-dup.png',
    name: 'Aceite Mayda 1 Litro',
    price: 12,
    soldCount: 1,
    stock: 2,
    storeId: 'Central',
    unit: 'und',
  },
  {
    active: true,
    categoryId: 'limpieza',
    cost: 8,
    description: 'Detergente',
    id: 'prd-detergente',
    imageUrl: 'https://example.com/detergente.png',
    name: 'Detergente',
    price: 20,
    soldCount: 3,
    stock: 20,
    storeId: 'Central',
    unit: 'und',
  },
];

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-30T09:00:00.000Z',
    customerAddress: 'Av 1',
    customerName: 'Rosa',
    customerPhone: '999111222',
    deliveryFee: 8,
    deliveryMethod: 'delivery',
    deliveryZoneId: 'sur',
    discount: 6,
    id: 'ord-1',
    items: [{ price: 12, productId: 'prd-aceite', productName: 'Aceite Mayda 1L', quantity: 2 }],
    paymentMethod: 'Yape',
    paymentOperationNumber: 'OP123',
    paymentStatus: 'verified',
    status: 'delivered',
    storeId: 'Central',
    subtotal: 24,
    total: 26,
  },
  {
    createdAt: '2026-05-30T09:08:00.000Z',
    customerAddress: 'Av 1',
    customerName: 'Rosa',
    customerPhone: '999111222',
    deliveryFee: 8,
    deliveryMethod: 'delivery',
    deliveryZoneId: 'sur',
    id: 'ord-dup',
    items: [{ price: 12, productId: 'prd-aceite', productName: 'Aceite Mayda 1L', quantity: 2 }],
    paymentMethod: 'Yape',
    paymentOperationNumber: 'OP123',
    paymentStatus: 'pending',
    status: 'confirmed',
    storeId: 'Central',
    subtotal: 24,
    total: 26,
  },
  {
    createdAt: '2026-05-30T10:00:00.000Z',
    customerAddress: 'Av 2',
    customerName: 'Luis',
    customerPhone: '999333444',
    deliveryMethod: 'pickup',
    id: 'ord-2',
    items: [{ price: 20, productId: 'prd-detergente', productName: 'Detergente', quantity: 1 }],
    paymentMethod: 'Efectivo',
    paymentStatus: 'verified',
    status: 'delivered',
    storeId: 'Central',
    total: 20,
  },
];

const stockMovements: StockMovement[] = [
  {
    createdAt: '2026-05-25T10:00:00.000Z',
    id: 'mov-entry',
    nextStock: 12,
    previousStock: 2,
    productId: 'prd-aceite',
    productName: 'Aceite Mayda 1L',
    quantity: 10,
    reason: 'Compra proveedor',
    storeId: 'Central',
    type: 'entry',
  },
  {
    createdAt: '2026-05-29T10:00:00.000Z',
    id: 'mov-loss',
    nextStock: -1,
    previousStock: 4,
    productId: 'prd-aceite',
    productName: 'Aceite Mayda 1L',
    quantity: -5,
    reason: 'Merma por vencimiento',
    storeId: 'Central',
    type: 'adjustment',
  },
];

test('inventory ledger explains purchases sales shrinkage adjustments transfers and counts', () => {
  const report = buildInventoryLedgerReport({
    manualEntries: [{
      createdAt: '2026-05-28T10:00:00.000Z',
      id: 'ledger-transfer-1',
      movementType: 'transfer',
      productId: 'prd-detergente',
      productName: 'Detergente',
      quantity: -2,
      referenceId: 'transfer-1',
      referenceType: 'transfer',
      runningStock: 18,
      storeId: 'Central',
      unitCost: 8,
      valueDelta: -16,
    }],
    now,
    orders,
    products,
    stockMovements,
    storeId: 'Central',
  });

  assert.equal(report.summary.totalEntries >= 6, true);
  assert.equal(report.lines.some((line) => line.movementType === 'purchase'), true);
  assert.equal(report.lines.some((line) => line.movementType === 'sale'), true);
  assert.equal(report.lines.some((line) => line.movementType === 'shrinkage'), true);
  assert.equal(report.lines.some((line) => line.movementType === 'transfer'), true);
  assert.equal(report.summary.negativeStockCount, 1);
  assert.equal(report.tone, 'red');
});

test('inventory valuation calculates average fifo last cost margin and expiry loss', () => {
  const lots: InventoryLotInput[] = [
    {
      expiresAt: '2026-06-04T00:00:00.000Z',
      id: 'lot-1',
      productId: 'prd-aceite',
      quantity: 5,
      receivedAt: '2026-05-01T10:00:00.000Z',
      unitCost: 6,
    },
    {
      expiresAt: '2026-08-01T00:00:00.000Z',
      id: 'lot-2',
      productId: 'prd-aceite',
      quantity: 5,
      receivedAt: '2026-05-20T10:00:00.000Z',
      unitCost: 8,
    },
  ];
  const report = buildInventoryValuationReport({
    lots,
    now,
    products,
    storeId: 'Central',
  });
  const aceite = report.lines.find((line) => line.productId === 'prd-aceite');

  assert.equal(aceite?.averageCost, 7);
  assert.equal(aceite?.fifoCost, 6);
  assert.equal(aceite?.lastCost, 8);
  assert.equal((aceite?.expiryLossEstimate ?? 0) > 0, true);
  assert.equal(report.summary.totalInventoryValue > 0, true);
});

test('cost centers separate revenue and cost by channel delivery category and manual dimensions', () => {
  const entries: CostCenterEntry[] = [
    {
      amount: -40,
      businessDate: '2026-05-30',
      dimension: 'campaign',
      id: 'campaign-cost',
      label: 'Promo fin de semana',
      source: 'promotion',
    },
    {
      amount: -25,
      businessDate: '2026-05-30',
      dimension: 'provider',
      id: 'provider-cost',
      label: 'Proveedor A',
      source: 'purchase',
    },
  ];
  const report = buildCostCenterReport({
    entries,
    now,
    orders,
    products,
  });

  assert.equal(report.lines.some((line) => line.dimension === 'channel'), true);
  assert.equal(report.lines.some((line) => line.dimension === 'delivery'), true);
  assert.equal(report.lines.some((line) => line.dimension === 'campaign' && line.profit < 0), true);
  assert.equal(report.summary.lossCenterCount >= 1, true);
});

test('product profitability combines discounts delivery claims shrinkage cost and rotation', () => {
  const report = buildProductProfitabilityReport({
    claimCostByProductId: { 'prd-aceite': 10 },
    now,
    orders,
    products,
    shrinkageCostByProductId: { 'prd-aceite': 35 },
    storeId: 'Central',
  });
  const aceite = report.lines.find((line) => line.productId === 'prd-aceite');

  assert.equal((aceite?.grossRevenue ?? 0) > 0, true);
  assert.equal((aceite?.discountAmount ?? 0) > 0, true);
  assert.equal((aceite?.deliveryCost ?? 0) > 0, true);
  assert.equal(aceite?.risk, 'red');
  assert.equal(report.summary.negativeProfitProductCount >= 1, true);
});

test('projected cash control warns when commitments break liquidity', () => {
  const commitments: CashFlowCommitment[] = [
    { amount: 120, dateKey: '2026-05-30', id: 'receivable-1', label: 'Pagos por cobrar', type: 'receivable' },
    { amount: 260, dateKey: '2026-05-30', id: 'purchase-1', label: 'Compra pendiente', type: 'purchase' },
    { amount: 140, dateKey: '2026-05-31', id: 'payable-1', label: 'Proveedor', type: 'payable' },
    { amount: 60, dateKey: '2026-06-01', id: 'promo-1', label: 'Promocion', type: 'promotion' },
  ];
  const report = buildProjectedCashControlReport({
    commitments,
    currentCash: 220,
    forecastDays: 4,
    now,
    safetyCashBuffer: 150,
  });

  assert.equal(report.summary.minimumCash < 0, true);
  assert.equal(report.summary.redDayCount >= 1, true);
});

test('goals and bonuses align sales margin claims stock payments and punctuality', () => {
  const goals: TeamGoal[] = [
    {
      actualValue: 900,
      bonusAmount: 80,
      id: 'sales',
      metric: 'sales',
      ownerId: 'seller-1',
      ownerLabel: 'Vendedor',
      periodEnd: '2026-06-06',
      periodStart: '2026-05-30',
      storeId: 'Central',
      targetValue: 1000,
    },
    {
      actualValue: 4,
      bonusAmount: 50,
      id: 'claims',
      metric: 'claims',
      ownerId: 'team',
      ownerLabel: 'Equipo',
      periodEnd: '2026-06-06',
      periodStart: '2026-05-30',
      storeId: 'Central',
      targetValue: 2,
    },
    {
      actualValue: 0.98,
      bonusAmount: 60,
      id: 'payments',
      metric: 'payment_reconciliation',
      ownerId: 'cashier-1',
      ownerLabel: 'Caja',
      periodEnd: '2026-06-06',
      periodStart: '2026-05-30',
      storeId: 'Central',
      targetValue: 0.95,
    },
  ];
  const report = buildGoalsBonusReport({ goals, now, storeId: 'Central' });

  assert.equal(report.summary.goalCount, 3);
  assert.equal(report.summary.earnedBonusAmount, 60);
  assert.equal(report.summary.atRiskGoalCount, 2);
});

test('emergency mode restricts risky actions when providers cash orders or stock are unstable', () => {
  const cashReport = buildProjectedCashControlReport({
    commitments: [{ amount: 500, dateKey: '2026-05-30', id: 'payable', label: 'Proveedor', type: 'payable' }],
    currentCash: 100,
    now,
    safetyCashBuffer: 150,
  });
  const report = buildEmergencyModeReport({
    cashReport,
    dependencyStatus: 'down',
    now,
    offlineQueueCount: 12,
    openOrderCount: 30,
    stockRiskCount: 5,
  });

  assert.equal(report.summary.active, true);
  assert.equal(report.summary.mode, 'critical');
  assert.equal(report.recommendedRestrictions.length >= 4, true);
});

test('duplicate control detects repeated payments orders and products before data gets dirty', () => {
  const report = buildDuplicateControlReport({
    now,
    orders,
    products,
  });
  const snapshot = createAdminFinancialControlSnapshot({
    kind: 'duplicate_control',
    report,
    storeId: 'Central',
  });

  assert.equal(report.summary.blockCount >= 2, true);
  assert.equal(report.lines.some((line) => line.entityType === 'payment'), true);
  assert.equal(report.lines.some((line) => line.entityType === 'product'), true);
  assert.equal(snapshot.storeId, 'central');
  assert.equal(snapshot.lines.length, report.lines.length);
});
