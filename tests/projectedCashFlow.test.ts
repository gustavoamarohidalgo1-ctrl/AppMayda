import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  CashClosure,
  DemandForecastReport,
  OperatingExpense,
  OwnerReplenishmentReport,
  Product,
  ReturnsRefundsReport,
  SupplierPayableReport,
} from '../packages/shared/src/admin';
import type { PromotionSettings } from '../packages/shared/src/services/promotionService';
import { buildProjectedCashFlowReport } from '../packages/shared/src/utils/projectedCashFlow';

const product: Product = {
  active: true,
  categoryId: 'bebidas',
  cost: 4,
  description: 'Agua',
  id: 'prd-agua',
  imageUrl: 'https://example.com/agua.jpg',
  name: 'Agua',
  price: 10,
  stock: 20,
  unit: 'botella',
};

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: '2026-05-28T12:00:00.000Z',
  countedTotal: 0,
  difference: 0,
  expectedTotal: 300,
  expenseTotal: 30,
  id: 'cash-preview',
  notes: '',
  payments: [],
};

const demandForecastReport: DemandForecastReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [
    {
      dateKey: '2026-05-28',
      dayLabel: 'Jue',
      dayOfWeek: 4,
      expectedDemand: 12,
      factors: ['campana activa'],
      productId: 'prd-agua',
      productName: 'Agua',
      recommendedPurchaseQuantity: 5,
      risk: 'healthy',
      stockAfterDemand: 8,
    },
  ],
  summary: {
    criticalStockoutCount: 0,
    forecastDays: 7,
    peakDateKey: '2026-05-28',
    peakDemand: 12,
    recommendedPurchaseQuantity: 5,
    staffingHint: 'Refuerzo ligero',
    warningCount: 0,
  },
};

const supplierPayableReport: SupplierPayableReport = {
  invoices: [
    {
      amount: 180,
      cashFlowCommittedAmount: 180,
      cashFlowDate: '2026-05-28',
      createdAt: '2026-05-27T10:00:00.000Z',
      daysUntilDue: 0,
      expectedAt: '2026-05-28',
      id: 'invoice-1',
      paidAmount: 0,
      paymentStatus: 'unpaid',
      productName: 'Agua',
      quantity: 20,
      remainingAmount: 180,
      status: 'due_soon',
      supplierName: 'Proveedor Norte',
      unitCost: 9,
    },
  ],
  suppliers: [],
  summary: {
    committedCashFlowAmount: 180,
    dueSoonAmount: 180,
    overdueAmount: 0,
    partialInvoiceCount: 0,
    partialPaidAmount: 0,
    paidAmount: 0,
    pendingAmount: 180,
    pendingInvoiceCount: 1,
    supplierCount: 1,
    totalPurchaseAmount: 180,
  },
};

const ownerReplenishmentReport: OwnerReplenishmentReport = {
  decisions: [
    {
      appliedRules: ['Mantener minimo 10 unidades'],
      availableStock: 3,
      blockedReasons: [],
      cashCommitment: 90,
      marginRate: 0.4,
      minStockTarget: 10,
      productId: 'prd-agua',
      productName: 'Agua',
      recommendation: 'Compra sugerida.',
      status: 'approved',
      suggestedQuantity: 10,
      supplierName: 'Proveedor Norte',
    },
  ],
  generatedAt: '2026-05-28T12:00:00.000Z',
  rules: [],
  summary: {
    approvedCount: 1,
    blockedCashCommitment: 0,
    blockedCount: 0,
    cashCommitment: 90,
    reviewCount: 0,
    ruleCount: 1,
    suggestedQuantity: 10,
  },
};

const returnsRefundsReport: ReturnsRefundsReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [
    {
      approvalRequired: true,
      auditCount: 0,
      cashLinked: false,
      claimId: 'claim-refund',
      customerName: 'Maria',
      customerPhone: '900111222',
      evidenceStatus: 'missing',
      nextAction: 'Revisar',
      orderId: 'MYD-1',
      paymentAction: 'Preparar reembolso.',
      paymentProofStatus: 'present',
      reason: 'payment_issue',
      reasonLabel: 'Pago',
      refundAmount: 60,
      resolutionType: 'refund',
      risk: 'high',
      status: 'open',
      statusLabel: 'Abierto',
      stockAction: 'Sin accion.',
    },
  ],
  summary: {
    approvalRequiredCount: 1,
    cashLinkedCount: 0,
    couponCount: 0,
    missingEvidenceCount: 1,
    openCount: 1,
    refundExposure: 60,
    refundReviewCount: 1,
    replacementCount: 0,
    stockActionCount: 0,
    totalCases: 1,
  },
};

const expenses: OperatingExpense[] = [
  {
    amount: 30,
    businessDate: '2026-05-28',
    category: 'movilidad',
    clientActionId: 'expense-1',
    createdAt: '2026-05-28T08:00:00.000Z',
    id: 'expense-1',
    paymentMethod: 'Efectivo',
  },
];

const promotions: PromotionSettings = {
  bannerText: '',
  bannerTitle: '',
  combos: [],
  coupon: { active: true, code: 'MAYDA5', discountAmount: 5, minAmount: 40 },
  featuredProductIds: ['prd-agua'],
  inactiveCustomerPromotion: { active: false, minDaysInactive: 30 },
  offerProductIds: ['prd-agua'],
  offerSchedule: { active: true, endDate: '2026-05-30', label: 'Promo', startDate: '2026-05-28' },
  weeklyCampaigns: [],
  whatsappTemplates: {
    alto_valor: '',
    frecuente: '',
    inactivo: '',
    nuevo: '',
  },
};

test('projected cash flow combines sales payables purchases refunds expenses and campaigns', () => {
  const report = buildProjectedCashFlowReport({
    cashClosurePreview,
    demandForecastReport,
    expenses,
    now: new Date('2026-05-28T12:00:00.000Z'),
    ownerReplenishmentReport,
    products: [product],
    promotions,
    returnsRefundsReport,
    safetyCashBuffer: 100,
    supplierPayableReport,
  });

  assert.equal(report.summary.forecastDays, 7);
  assert.equal(report.summary.totalExpectedSales > 120, true);
  assert.equal(report.summary.totalSupplierPayablesDue, 180);
  assert.equal(report.summary.totalOwnerPurchaseAmount, 90);
  assert.equal(report.summary.totalRefundExposure, 60);
  assert.equal(report.summary.totalProjectedExpenses >= 30, true);
  assert.equal(report.lines[0]?.campaignLiftAmount > 0, true);
  assert.equal(report.lines[0]?.risk, 'yellow');
  assert.match(report.summary.recommendedAction, /Comprar|compra|No comprar/);
});
