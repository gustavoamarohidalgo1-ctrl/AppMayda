import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  AdvancedInventoryReport,
  CustomerLoyaltyActionReport,
  CustomerProfitabilityReport,
  InventoryBatchExpiryReport,
  OrderClaim,
  Product,
  PurchaseEntry,
  StockMovement,
  TodayActionCenterReport,
} from '../packages/shared/src/admin';
import { buildAdminGlobalSearchReport } from '../packages/shared/src/utils/adminGlobalSearch';
import { buildOwnerDailyAssistantReport } from '../packages/shared/src/utils/ownerDailyAssistant';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import { buildStockoutPredictionReport } from '../packages/shared/src/utils/stockoutPrediction';
import { buildWhatsappCampaignAssistantReport } from '../packages/shared/src/utils/whatsappCampaignAssistant';

const now = new Date('2026-05-28T12:00:00.000Z');

const product: Product = {
  active: true,
  categoryId: 'bebidas',
  cost: 4,
  description: 'Agua sin gas',
  id: 'prd-agua',
  imageUrl: 'https://example.com/agua.jpg',
  minStock: 5,
  name: 'Agua',
  price: 10,
  stock: 2,
  unit: 'botella',
};

const order: AdminOrder = {
  createdAt: '2026-05-28T08:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Maria',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-AST-1',
  items: [{ price: 10, productId: product.id, productName: product.name, quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'pending',
  total: 20,
};

const advancedInventoryReport: AdvancedInventoryReport = {
  kardex: [],
  lines: [
    {
      availableStock: 2,
      daysWithoutSale: 0,
      expirationQuantity: 0,
      kardex: [],
      lastSaleAt: order.createdAt,
      lossQuantity: 0,
      minStock: 5,
      pendingPurchaseQuantity: 0,
      physicalStock: 2,
      predictedStockoutDays: 2,
      productId: product.id,
      productName: product.name,
      recommendedPurchaseQuantity: 8,
      recommendedSupplierName: 'Proveedor Norte',
      reservedStock: 0,
      slowRotationRisk: false,
      soldLast30Days: 30,
      stockoutRisk: 'warning',
      storeId: 'main',
      turnoverRate: 1,
      wasteQuantity: 0,
    },
  ],
  reservedByProductId: {},
  summary: {
    availableStock: 2,
    criticalStockoutCount: 0,
    expirationQuantity: 0,
    lossQuantity: 0,
    physicalStock: 2,
    predictedStockoutCount: 1,
    recommendedPurchaseQuantity: 8,
    reservedStock: 0,
    slowRotationCount: 0,
    stockAtRiskCount: 1,
    supplierSuggestionCount: 1,
    wasteQuantity: 0,
  },
};

const purchase: PurchaseEntry = {
  clientActionId: 'purchase-agua',
  createdAt: '2026-05-27T08:00:00.000Z',
  id: 'purchase-agua',
  productId: product.id,
  productName: product.name,
  quantity: 10,
  receivedAt: '2026-05-27T08:00:00.000Z',
  status: 'received',
  supplierInvoiceNumber: 'F001-777',
  supplierName: 'Proveedor Norte',
  unitCost: 4,
};

const inventoryBatchExpiryReport: InventoryBatchExpiryReport = {
  batches: [
    {
      batchCode: 'F001-777',
      cashTied: 16,
      daysToExpire: 4,
      expirationDate: '2026-06-01',
      fefoPriority: 1,
      id: 'batch-agua',
      productId: product.id,
      productName: product.name,
      receivedAt: purchase.receivedAt ?? purchase.createdAt,
      receivedQuantity: 10,
      recommendation: 'Vender primero.',
      remainingQuantity: 4,
      risk: 'red',
      status: 'sell_first',
      supplierName: purchase.supplierName,
      unitCost: 4,
    },
  ],
  generatedAt: now.toISOString(),
  summary: {
    batchCount: 1,
    cashAtRisk: 16,
    expiredBlockedCount: 0,
    expiringSoonCount: 1,
    fefoSellFirstCount: 1,
    supplierCount: 1,
  },
};

const claim: OrderClaim = {
  createdAt: '2026-05-28T09:00:00.000Z',
  customerName: order.customerName,
  customerPhone: order.customerPhone,
  id: 'claim-agua',
  impact: {
    cash: 'customer_follow_up',
    customer: 'customer_follow_up',
    stock: 'stock_review',
    summary: 'Revisar producto danado',
  },
  note: 'botella danada',
  orderId: order.id,
  reason: 'damaged_product',
  status: 'open',
  total: order.total,
  updatedAt: '2026-05-28T09:00:00.000Z',
};

const movement: StockMovement = {
  createdAt: '2026-05-28T10:00:00.000Z',
  id: 'mov-agua',
  nextStock: 2,
  previousStock: 4,
  productId: product.id,
  productName: product.name,
  quantity: -2,
  reason: 'Venta FEFO',
  type: 'sale',
};

test('stockout prediction tells the owner when a product runs out', () => {
  const report = buildStockoutPredictionReport({ advancedInventoryReport, now });

  assert.equal(report.summary.forecastedCount, 1);
  assert.equal(report.lines[0]?.daysLabel, 'se acaba en 2 dias');
  assert.equal(report.lines[0]?.actionLabel, 'Comprar hoy');
});

test('owner daily assistant summarizes sales cash risk and first decision', () => {
  const paymentReconciliationReport = buildPaymentReconciliationReport([order], { now });
  const stockoutPredictionReport = buildStockoutPredictionReport({ advancedInventoryReport, now });
  const todayActionCenterReport: TodayActionCenterReport = {
    actions: [
      {
        actionLabel: 'Revisar pago',
        detail: `${order.id} sin comprobante.`,
        domain: 'payments',
        entityId: order.id,
        id: 'payment-action',
        impactAmount: order.total,
        priority: 'critical',
        score: 100,
        targetTab: 'orders',
        title: 'Pago dudoso',
      },
    ],
    generatedAt: now.toISOString(),
    summary: {
      actionCount: 1,
      criticalCount: 1,
      customerActionCount: 0,
      estimatedCashImpact: order.total,
      expiryActionCount: 0,
      highCount: 0,
      orderActionCount: 0,
      paymentActionCount: 1,
      purchaseActionCount: 0,
      stockActionCount: 0,
    },
  };
  const report = buildOwnerDailyAssistantReport({
    activeCashShiftOpen: false,
    cashCloseStats: { netExpectedTotal: 20, paidTotal: 0, pendingCashTotal: 0 },
    dashboardStats: { activeOrders: 1, ordersToday: 1, salesToday: 20 },
    delayedOrderCount: 1,
    now,
    paymentReconciliationReport,
    readyOrderCount: 0,
    stockoutPredictionReport,
    todayActionCenterReport,
  });

  assert.equal(report.riskTone, 'red');
  assert.equal(report.nextDecision.targetTab, 'orders');
  assert.match(report.summaryLines.join(' '), /pagos dudosos/i);
});

test('admin global search finds orders customers products suppliers batches claims payments and stock movements', () => {
  const paymentReconciliationReport = buildPaymentReconciliationReport([order], { now });
  const report = buildAdminGlobalSearchReport({
    claims: [claim],
    customers: [
      {
        address: order.customerAddress,
        averageDaysBetweenOrders: null,
        campaignEligible: true,
        campaignReason: 'Cliente nuevo',
        daysSinceLastContact: null,
        daysSinceLastOrder: 0,
        favoriteProducts: [{ name: product.name, quantity: 2 }],
        firstOrderAt: order.createdAt,
        frequencyLabel: 'Primera compra',
        lastOrderAt: order.createdAt,
        loyalty: { benefits: [], level: 'nuevo', nextRewardAmount: 300, points: 20, referralCode: 'REF-MARIA' },
        name: order.customerName,
        orderCount: 1,
        orders: [order],
        phone: order.customerPhone,
        reminderLabel: 'Nuevo',
        segment: 'nuevo',
        tags: ['nuevo'],
        totalSpent: order.total,
      },
    ],
    inventoryBatchExpiryReport,
    orders: [order],
    paymentReconciliationReport,
    products: [product],
    purchases: [purchase],
    query: 'agua',
    stockMovements: [movement],
  });
  const kinds = new Set(report.results.map((result) => result.kind));
  const paymentReport = buildAdminGlobalSearchReport({
    claims: [claim],
    customers: [],
    inventoryBatchExpiryReport,
    orders: [order],
    paymentReconciliationReport,
    products: [product],
    purchases: [purchase],
    query: order.id,
    stockMovements: [movement],
  });
  const paymentKinds = new Set(paymentReport.results.map((result) => result.kind));

  assert.equal(kinds.has('order'), true);
  assert.equal(kinds.has('customer'), true);
  assert.equal(kinds.has('product'), true);
  assert.equal(kinds.has('batch'), true);
  assert.equal(kinds.has('claim'), true);
  assert.equal(kinds.has('stock'), true);
  assert.equal(kinds.has('supplier'), true);
  assert.equal(paymentKinds.has('payment'), true);
});

test('whatsapp campaign assistant protects margin before suggesting coupons', () => {
  const customerLoyaltyActionReport: CustomerLoyaltyActionReport = {
    actions: [
      {
        actionType: 'recovery',
        couponCode: 'VOLVER10',
        detail: 'Sin compra hace 30 dias',
        name: order.customerName,
        phone: order.customerPhone,
        priority: 100,
        segment: 'inactivo',
        suggestedProducts: [product.name],
        title: 'Recuperar cliente',
      },
    ],
    segments: [],
    summary: {
      birthdayActions: 0,
      couponActions: 1,
      highValueAtRisk: 0,
      reorderActions: 0,
      totalActions: 1,
    },
  };
  const customerProfitabilityReport: CustomerProfitabilityReport = {
    customers: [
      {
        averageTicket: 20,
        claimCost: 0,
        claimCount: 0,
        deliveryCost: 0,
        discountAmount: 0,
        favoriteProducts: [product.name],
        frequencyLabel: 'Mensual',
        futureValueEstimate: 30,
        grossMargin: 12,
        name: order.customerName,
        orderCount: 1,
        phone: order.customerPhone,
        productCost: 8,
        realMargin: 12,
        realMarginRate: 0.6,
        recommendation: 'Recuperar con cupon protegido.',
        revenue: 20,
        risk: 'green',
        segment: 'inactivo',
        segmentLabel: 'Inactivos',
        usedDiscountCount: 0,
      },
    ],
    segments: [],
    summary: {
      atRiskCustomerCount: 0,
      averageMarginRate: 0.6,
      customerCount: 1,
      deliveryCost: 0,
      discountAmount: 0,
      futureValueEstimate: 30,
      profitableCustomerCount: 1,
      totalRealMargin: 12,
      totalRevenue: 20,
    },
  };
  const report = buildWhatsappCampaignAssistantReport({
    customerLoyaltyActionReport,
    customerProfitabilityReport,
    now,
  });

  assert.equal(report.summary.inactiveCount, 1);
  assert.equal(report.summary.marginProtectedCount, 1);
  assert.equal(report.lines[0]?.couponCode, 'VOLVER10');
});
