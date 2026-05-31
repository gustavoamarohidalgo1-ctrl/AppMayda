import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdvancedInventoryReport,
  IntelligentPurchasingReport,
  Product,
  PurchaseEntry,
  Supplier360Report,
  SupplierPayableReport,
} from '../packages/shared/src/admin';
import { buildOwnerReplenishmentReport } from '../packages/shared/src/utils/ownerReplenishmentRules';

const products: Product[] = [
  {
    active: true,
    categoryId: 'bebidas',
    cost: 5,
    description: 'Agua premium',
    id: 'prd-agua',
    imageUrl: 'https://example.com/agua.jpg',
    minStock: 4,
    name: 'Agua',
    price: 15,
    stock: 2,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 9,
    description: 'Snack bajo margen',
    id: 'prd-snack',
    imageUrl: 'https://example.com/snack.jpg',
    minStock: 4,
    name: 'Snack',
    price: 10,
    stock: 1,
    unit: 'paquete',
  },
];

const advancedInventoryReport: AdvancedInventoryReport = {
  kardex: [],
  lines: [
    {
      availableStock: 2,
      daysWithoutSale: 1,
      expirationQuantity: 0,
      kardex: [],
      lossQuantity: 0,
      minStock: 4,
      pendingPurchaseQuantity: 0,
      physicalStock: 2,
      predictedStockoutDays: 2,
      productId: 'prd-agua',
      productName: 'Agua',
      recommendedPurchaseQuantity: 8,
      recommendedSupplierName: 'Proveedor Norte',
      reservedStock: 0,
      slowRotationRisk: false,
      soldLast30Days: 20,
      stockoutRisk: 'warning',
      storeId: 'default',
      turnoverRate: 1,
      wasteQuantity: 0,
    },
    {
      availableStock: 1,
      daysWithoutSale: 2,
      expirationQuantity: 0,
      kardex: [],
      lossQuantity: 0,
      minStock: 4,
      pendingPurchaseQuantity: 0,
      physicalStock: 1,
      predictedStockoutDays: 1,
      productId: 'prd-snack',
      productName: 'Snack',
      recommendedPurchaseQuantity: 9,
      recommendedSupplierName: 'Proveedor Riesgo',
      reservedStock: 0,
      slowRotationRisk: false,
      soldLast30Days: 18,
      stockoutRisk: 'critical',
      storeId: 'default',
      turnoverRate: 1,
      wasteQuantity: 0,
    },
  ],
  reservedByProductId: {},
  summary: {
    availableStock: 3,
    criticalStockoutCount: 1,
    expirationQuantity: 0,
    lossQuantity: 0,
    physicalStock: 3,
    predictedStockoutCount: 2,
    recommendedPurchaseQuantity: 17,
    reservedStock: 0,
    slowRotationCount: 0,
    stockAtRiskCount: 2,
    supplierSuggestionCount: 2,
    wasteQuantity: 0,
  },
};

const intelligentPurchasingReport: IntelligentPurchasingReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [
    {
      availableStock: 2,
      cashCommitment: 40,
      forecastDemand: 10,
      marginRate: 0.67,
      payableRisk: 'clear',
      preferredPaymentTiming: 'after_receipt',
      productId: 'prd-agua',
      productName: 'Agua',
      reason: 'Bajo minimo.',
      recommendedQuantity: 8,
      recommendedSupplierName: 'Proveedor Norte',
      stockRisk: 'warning',
      supplierRisk: 'green',
      urgency: 'planned',
    },
    {
      availableStock: 1,
      cashCommitment: 81,
      forecastDemand: 12,
      marginRate: 0.1,
      payableRisk: 'overdue',
      preferredPaymentTiming: 'split_payment',
      productId: 'prd-snack',
      productName: 'Snack',
      reason: 'Quiebre probable.',
      recommendedQuantity: 9,
      recommendedSupplierName: 'Proveedor Riesgo',
      stockRisk: 'critical',
      supplierRisk: 'red',
      urgency: 'critical',
    },
  ],
  summary: {
    cashCommitment: 121,
    criticalCount: 1,
    lineCount: 2,
    payableDebtAmount: 300,
    plannedCount: 1,
    recommendedQuantity: 17,
    supplierRiskCount: 1,
    topSupplierName: 'Proveedor Norte',
  },
};

const supplier360Report: Supplier360Report = {
  suppliers: [
    {
      averageLeadTimeDays: 2,
      creditNoteAmount: 0,
      debtAmount: 0,
      deliveryComplianceRate: 1,
      differenceAmount: 0,
      priceTrend: 'flat',
      productCount: 1,
      productNames: ['Agua'],
      purchaseCount: 3,
      rankingScore: 95,
      risk: 'green',
      supplierName: 'Proveedor Norte',
      totalPurchasedAmount: 200,
    },
    {
      averageLeadTimeDays: 5,
      creditNoteAmount: 0,
      debtAmount: 300,
      deliveryComplianceRate: 0.4,
      differenceAmount: 20,
      priceTrend: 'up',
      productCount: 1,
      productNames: ['Snack'],
      purchaseCount: 2,
      rankingScore: 20,
      risk: 'red',
      supplierName: 'Proveedor Riesgo',
      totalPurchasedAmount: 300,
    },
  ],
  summary: {
    averageDeliveryComplianceRate: 0.7,
    debtAmount: 300,
    differenceAmount: 20,
    redRiskCount: 1,
    supplierCount: 2,
    topSupplierName: 'Proveedor Norte',
    yellowRiskCount: 0,
  },
};

const supplierPayableReport: SupplierPayableReport = {
  invoices: [],
  suppliers: [],
  summary: {
    committedCashFlowAmount: 200,
    dueSoonAmount: 0,
    overdueAmount: 0,
    partialInvoiceCount: 0,
    partialPaidAmount: 0,
    paidAmount: 0,
    pendingAmount: 200,
    pendingInvoiceCount: 1,
    supplierCount: 1,
    totalPurchaseAmount: 200,
  },
};

const purchases: PurchaseEntry[] = [
  {
    clientActionId: 'purchase-snack',
    createdAt: '2026-05-27T10:00:00.000Z',
    id: 'purchase-snack',
    previousUnitCost: 7,
    productId: 'prd-snack',
    productName: 'Snack',
    quantity: 10,
    receivedAt: '2026-05-27T10:00:00.000Z',
    status: 'received',
    supplierName: 'Proveedor Riesgo',
    unitCost: 9,
  },
];

test('owner replenishment rules approve, review or block purchase suggestions', () => {
  const report = buildOwnerReplenishmentReport({
    advancedInventoryReport,
    cashCommitmentCap: 260,
    intelligentPurchasingReport,
    minMarginRate: 0.25,
    now: new Date('2026-05-28T12:00:00.000Z'),
    products,
    purchases,
    supplier360Report,
    supplierPayableReport,
  });
  const water = report.decisions.find((decision) => decision.productId === 'prd-agua');
  const snack = report.decisions.find((decision) => decision.productId === 'prd-snack');

  assert.equal(report.summary.ruleCount, 5);
  assert.equal(report.summary.suggestedQuantity, 17);
  assert.equal(report.summary.blockedCount >= 1, true);
  assert.equal(water?.status, 'approved');
  assert.equal(snack?.status, 'blocked');
  assert.match(snack?.blockedReasons.join(' ') ?? '', /margen|caja|sobreprecio/);
  assert.equal(report.rules.some((rule) => rule.type === 'preferred_supplier'), true);
});
