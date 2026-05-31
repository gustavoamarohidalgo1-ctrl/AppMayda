import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdvancedInventoryReport,
  Category,
  DemandForecastReport,
  Product,
  ProductCategoryProfitabilityReport,
  SalesCatalogHealthReport,
  Supplier360Report,
} from '../packages/shared/src/admin';
import { buildOptimalAssortmentReport } from '../packages/shared/src/utils/optimalAssortment';

const categories: Category[] = [
  { accent: '#0f766e', id: 'bebidas', name: 'Bebidas' },
];

const products: Product[] = [
  {
    active: true,
    categoryId: 'bebidas',
    cost: 4,
    description: 'Agua rentable',
    id: 'prd-grow',
    imageUrl: 'https://example.com/grow.jpg',
    name: 'Agua rentable',
    price: 12,
    stock: 20,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'bebidas',
    cost: 9,
    description: 'Bebida cara',
    id: 'prd-substitute',
    imageUrl: 'https://example.com/sub.jpg',
    name: 'Bebida con proveedor malo',
    price: 10,
    stock: 8,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'bebidas',
    cost: 5,
    description: 'Producto inmovilizado',
    id: 'prd-exit',
    imageUrl: 'https://example.com/exit.jpg',
    name: 'Lento inmovilizado',
    price: 7,
    stock: 40,
    unit: 'botella',
  },
];

const advancedInventoryReport: AdvancedInventoryReport = {
  kardex: [],
  lines: [
    {
      availableStock: 20,
      daysWithoutSale: 1,
      expirationQuantity: 0,
      kardex: [],
      lossQuantity: 0,
      minStock: 5,
      pendingPurchaseQuantity: 0,
      physicalStock: 20,
      predictedStockoutDays: 20,
      productId: 'prd-grow',
      productName: 'Agua rentable',
      recommendedPurchaseQuantity: 0,
      reservedStock: 0,
      slowRotationRisk: false,
      soldLast30Days: 20,
      stockoutRisk: 'healthy',
      storeId: 'default',
      turnoverRate: 1,
      wasteQuantity: 0,
    },
    {
      availableStock: 8,
      daysWithoutSale: 4,
      expirationQuantity: 0,
      kardex: [],
      lossQuantity: 0,
      minStock: 5,
      pendingPurchaseQuantity: 0,
      physicalStock: 8,
      predictedStockoutDays: 10,
      productId: 'prd-substitute',
      productName: 'Bebida con proveedor malo',
      recommendedPurchaseQuantity: 0,
      reservedStock: 0,
      slowRotationRisk: false,
      soldLast30Days: 8,
      stockoutRisk: 'healthy',
      storeId: 'default',
      turnoverRate: 1,
      wasteQuantity: 0,
    },
    {
      availableStock: 40,
      daysWithoutSale: 60,
      expirationQuantity: 0,
      kardex: [],
      lossQuantity: 0,
      minStock: 5,
      pendingPurchaseQuantity: 0,
      physicalStock: 40,
      predictedStockoutDays: null,
      productId: 'prd-exit',
      productName: 'Lento inmovilizado',
      recommendedPurchaseQuantity: 0,
      reservedStock: 0,
      slowRotationRisk: true,
      soldLast30Days: 0,
      stockoutRisk: 'healthy',
      storeId: 'default',
      turnoverRate: 0,
      wasteQuantity: 0,
    },
  ],
  reservedByProductId: {},
  summary: {
    availableStock: 68,
    criticalStockoutCount: 0,
    expirationQuantity: 0,
    lossQuantity: 0,
    physicalStock: 68,
    predictedStockoutCount: 0,
    recommendedPurchaseQuantity: 0,
    reservedStock: 0,
    slowRotationCount: 1,
    stockAtRiskCount: 0,
    supplierSuggestionCount: 0,
    wasteQuantity: 0,
  },
};

const demandForecastReport: DemandForecastReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [
    {
      dateKey: '2026-05-28',
      dayLabel: 'Jue',
      dayOfWeek: 4,
      expectedDemand: 8,
      factors: [],
      productId: 'prd-grow',
      productName: 'Agua rentable',
      recommendedPurchaseQuantity: 0,
      risk: 'healthy',
      stockAfterDemand: 12,
    },
  ],
  summary: {
    criticalStockoutCount: 0,
    forecastDays: 7,
    peakDateKey: '2026-05-28',
    peakDemand: 8,
    recommendedPurchaseQuantity: 0,
    staffingHint: 'Normal',
    warningCount: 0,
  },
};

const profitabilityReport: ProductCategoryProfitabilityReport = {
  categories: [],
  generatedAt: '2026-05-28T12:00:00.000Z',
  products: [
    {
      categoryId: 'bebidas',
      categoryName: 'Bebidas',
      claimImpact: 0,
      discountImpact: 2,
      grossProfit: 80,
      marginRate: 0.6,
      netProfit: 70,
      orderCount: 5,
      productCost: 40,
      productId: 'prd-grow',
      productName: 'Agua rentable',
      promotionImpact: 0,
      purchaseCostTrend: 'flat',
      recommendation: 'push',
      recommendationDetail: 'Empujar.',
      returnImpact: 0,
      revenue: 120,
      risk: 'green',
      shrinkageImpact: 0,
      stockCashTied: 80,
      unitsSold: 10,
    },
    {
      categoryId: 'bebidas',
      categoryName: 'Bebidas',
      claimImpact: 8,
      discountImpact: 3,
      grossProfit: 4,
      marginRate: 0.1,
      netProfit: 2,
      orderCount: 2,
      productCost: 36,
      productId: 'prd-substitute',
      productName: 'Bebida con proveedor malo',
      promotionImpact: 0,
      purchaseCostTrend: 'up',
      recommendation: 'raise_price',
      recommendationDetail: 'Subir precio.',
      returnImpact: 8,
      revenue: 40,
      risk: 'yellow',
      shrinkageImpact: 0,
      stockCashTied: 72,
      unitsSold: 4,
    },
    {
      categoryId: 'bebidas',
      categoryName: 'Bebidas',
      claimImpact: 0,
      discountImpact: 0,
      grossProfit: 0,
      marginRate: 0,
      netProfit: 0,
      orderCount: 0,
      productCost: 0,
      productId: 'prd-exit',
      productName: 'Lento inmovilizado',
      promotionImpact: 0,
      purchaseCostTrend: 'missing',
      recommendation: 'liquidate',
      recommendationDetail: 'Liquidar.',
      returnImpact: 0,
      revenue: 0,
      risk: 'red',
      shrinkageImpact: 0,
      stockCashTied: 200,
      unitsSold: 0,
    },
  ],
  summary: {
    averageMarginRate: 0.45,
    categoryCount: 1,
    liquidateCount: 1,
    lossProductCount: 0,
    pauseCount: 0,
    productCount: 3,
    pushCount: 1,
    raisePriceCount: 1,
    stockCashTiedAmount: 352,
    totalNetProfit: 72,
    totalRevenue: 160,
  },
};

const salesCatalogHealthReport: SalesCatalogHealthReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [
    {
      cashTiedAmount: 200,
      issueType: 'slow_cash_tied',
      productId: 'prd-exit',
      productName: 'Lento inmovilizado',
      recommendation: 'Liquidar.',
      salesSignal: 'Stock lento.',
      severity: 'medium',
    },
  ],
  summary: {
    blockedSellabilityCount: 0,
    cashTiedAmount: 200,
    categoryRiskCount: 0,
    comboRiskCount: 0,
    hiddenDemandCount: 0,
    noStockCount: 0,
    presentationIssueCount: 0,
    promoRiskCount: 0,
    sellableScore: 94,
    slowCashTiedCount: 1,
  },
};

const supplier360Report: Supplier360Report = {
  suppliers: [
    {
      averageLeadTimeDays: 7,
      creditNoteAmount: 0,
      debtAmount: 200,
      deliveryComplianceRate: 0.4,
      differenceAmount: 15,
      priceTrend: 'up',
      productCount: 1,
      productNames: ['Bebida con proveedor malo'],
      purchaseCount: 2,
      rankingScore: 20,
      risk: 'red',
      supplierName: 'Proveedor Riesgo',
      totalPurchasedAmount: 300,
    },
  ],
  summary: {
    averageDeliveryComplianceRate: 0.4,
    debtAmount: 200,
    differenceAmount: 15,
    redRiskCount: 1,
    supplierCount: 1,
    topSupplierName: 'Proveedor Riesgo',
    yellowRiskCount: 0,
  },
};

test('optimal assortment recommends grow substitute maintain or exit using margin rotation suppliers and stock cash', () => {
  const report = buildOptimalAssortmentReport({
    advancedInventoryReport,
    categories,
    demandForecastReport,
    now: new Date('2026-05-28T12:00:00.000Z'),
    productCategoryProfitabilityReport: profitabilityReport,
    products,
    salesCatalogHealthReport,
    supplier360Report,
  });
  const grow = report.lines.find((line) => line.productId === 'prd-grow');
  const substitute = report.lines.find((line) => line.productId === 'prd-substitute');
  const exit = report.lines.find((line) => line.productId === 'prd-exit');

  assert.equal(report.summary.productCount, 3);
  assert.equal(report.summary.growCount, 1);
  assert.equal(report.summary.substituteCount, 1);
  assert.equal(report.summary.exitCount, 1);
  assert.equal(grow?.action, 'grow');
  assert.equal(substitute?.action, 'substitute');
  assert.equal(substitute?.substituteProductName, 'Agua rentable');
  assert.equal(exit?.action, 'exit');
  assert.equal(report.categories[0]?.categoryName, 'Bebidas');
});
