import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdvancedInventoryReport,
  DemandForecastReport,
  Product,
  Supplier360Report,
  SupplierPayableReport,
} from '../packages/shared/src/admin';
import { buildIntelligentPurchasingReport } from '../packages/shared/src/utils/intelligentPurchasing';

const product: Product = {
  active: true,
  categoryId: 'bebidas',
  cost: 4,
  description: 'Agua',
  id: 'prd-agua',
  imageUrl: 'https://example.com/agua.jpg',
  minStock: 6,
  name: 'Agua',
  price: 10,
  stock: 0,
  unit: 'botella',
};

const inventoryReport: AdvancedInventoryReport = {
  kardex: [],
  lines: [
    {
      availableStock: 0,
      daysWithoutSale: 1,
      expirationQuantity: 0,
      kardex: [],
      lastSaleAt: '2026-05-27T10:00:00.000Z',
      lossQuantity: 0,
      minStock: 6,
      pendingPurchaseQuantity: 0,
      physicalStock: 0,
      predictedStockoutDays: 0,
      productId: 'prd-agua',
      productName: 'Agua',
      recommendedPurchaseQuantity: 12,
      recommendedSupplierName: 'Proveedor Norte',
      reservedStock: 0,
      slowRotationRisk: false,
      soldLast30Days: 30,
      stockoutRisk: 'critical',
      storeId: 'default',
      turnoverRate: 30,
      wasteQuantity: 0,
    },
  ],
  reservedByProductId: {},
  summary: {
    availableStock: 0,
    criticalStockoutCount: 1,
    expirationQuantity: 0,
    lossQuantity: 0,
    physicalStock: 0,
    predictedStockoutCount: 1,
    recommendedPurchaseQuantity: 12,
    reservedStock: 0,
    slowRotationCount: 0,
    stockAtRiskCount: 1,
    supplierSuggestionCount: 1,
    wasteQuantity: 0,
  },
};

const forecastReport: DemandForecastReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [
    {
      dateKey: '2026-05-28',
      dayLabel: 'Jue',
      dayOfWeek: 4,
      expectedDemand: 8,
      factors: ['campana activa'],
      productId: 'prd-agua',
      productName: 'Agua',
      recommendedPurchaseQuantity: 10,
      risk: 'critical',
      stockAfterDemand: 0,
    },
  ],
  summary: {
    criticalStockoutCount: 1,
    forecastDays: 1,
    peakDateKey: '2026-05-28',
    peakDemand: 8,
    recommendedPurchaseQuantity: 10,
    staffingHint: 'Refuerzo ligero',
    warningCount: 0,
  },
};

const supplier360Report: Supplier360Report = {
  suppliers: [
    {
      averageLeadTimeDays: 3,
      creditNoteAmount: 0,
      debtAmount: 400,
      deliveryComplianceRate: 0.5,
      differenceAmount: 25,
      priceTrend: 'up',
      productCount: 1,
      productNames: ['Agua'],
      purchaseCount: 4,
      rankingScore: 40,
      risk: 'red',
      supplierName: 'Proveedor Norte',
      totalPurchasedAmount: 800,
    },
  ],
  summary: {
    averageDeliveryComplianceRate: 0.5,
    debtAmount: 400,
    differenceAmount: 25,
    redRiskCount: 1,
    supplierCount: 1,
    topSupplierName: 'Proveedor Norte',
    yellowRiskCount: 0,
  },
};

const supplierPayableReport: SupplierPayableReport = {
  invoices: [],
  suppliers: [
    {
      averageUnitCost: 4,
      committedCashFlowAmount: 200,
      dueSoonAmount: 0,
      invoiceCount: 1,
      overdueAmount: 200,
      paidAmount: 0,
      partialInvoiceCount: 0,
      partialPaidAmount: 0,
      pendingAmount: 200,
      pendingOrderCount: 1,
      rankingScore: 1,
      receivedOrderCount: 0,
      supplierName: 'Proveedor Norte',
      totalAmount: 200,
    },
  ],
  summary: {
    committedCashFlowAmount: 200,
    dueSoonAmount: 0,
    overdueAmount: 200,
    partialInvoiceCount: 0,
    partialPaidAmount: 0,
    paidAmount: 0,
    pendingAmount: 200,
    pendingInvoiceCount: 1,
    supplierCount: 1,
    totalPurchaseAmount: 200,
  },
};

test('intelligent purchasing combines forecast, stock, supplier risk and payables', () => {
  const report = buildIntelligentPurchasingReport({
    advancedInventoryReport: inventoryReport,
    demandForecastReport: forecastReport,
    fallbackMargin: 0.3,
    now: new Date('2026-05-28T12:00:00.000Z'),
    products: [product],
    supplier360Report,
    supplierPayableReport,
  });

  assert.equal(report.summary.criticalCount, 1);
  assert.equal(report.summary.recommendedQuantity, 12);
  assert.equal(report.summary.cashCommitment, 48);
  assert.equal(report.summary.payableDebtAmount, 200);
  assert.equal(report.lines[0]?.recommendedSupplierName, 'Proveedor Norte');
  assert.equal(report.lines[0]?.preferredPaymentTiming, 'split_payment');
  assert.match(report.lines[0]?.reason ?? '', /Quiebre|Forecast/);
});
