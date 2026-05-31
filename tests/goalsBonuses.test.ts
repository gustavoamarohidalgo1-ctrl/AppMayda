import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AdminTeamMember, CashClosure, Product } from '../packages/shared/src/admin';
import { buildCustomerCrmInsights } from '../packages/shared/src/utils/customerCrm';
import type { AdvancedOrderQualityReport } from '../packages/shared/src/utils/orderQualityControl';
import type { OperationalSlaReport } from '../packages/shared/src/utils/operationalSla';
import { buildGoalsBonusesReport } from '../packages/shared/src/utils/goalsBonuses';

const now = new Date('2026-05-28T12:00:00.000Z');

const product: Product = {
  active: true,
  categoryId: 'cat',
  cost: 10,
  description: 'Meta',
  id: 'prd-goal',
  imageUrl: 'https://example.com/goal.jpg',
  minStock: 4,
  name: 'Producto Meta',
  price: 30,
  stock: 20,
  storeId: 'main',
  unit: 'und',
};

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-25T10:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Cliente Meta',
    customerPhone: '987654321',
    deliveryMethod: 'pickup',
    id: 'MYD-GOAL-1',
    items: [{ price: 30, productId: product.id, productName: product.name, quantity: 20 }],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    storeId: 'main',
    total: 600,
  },
  {
    createdAt: '2026-05-28T10:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Cliente Meta',
    customerPhone: '987654321',
    deliveryMethod: 'pickup',
    id: 'MYD-GOAL-2',
    items: [{ price: 30, productId: product.id, productName: product.name, quantity: 10 }],
    paymentMethod: 'Plin',
    paymentStatus: 'verified',
    status: 'delivered',
    storeId: 'main',
    total: 300,
  },
];

const teamMembers: AdminTeamMember[] = [
  { createdAt: now.toISOString(), email: 'ventas@mayda.local', role: 'seller', storeId: 'main' },
  { createdAt: now.toISOString(), email: 'caja@mayda.local', role: 'cashier', storeId: 'main' },
];

const cashClosure: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: now.toISOString(),
  countedTotal: 900,
  difference: 0,
  expectedTotal: 900,
  id: 'cash-goal',
  notes: '',
  payments: [{ countedTotal: 900, difference: 0, expectedTotal: 900, method: 'Yape' }],
  storeId: 'main',
};

const orderQualityReport: AdvancedOrderQualityReport = {
  causeRanking: [],
  issues: [],
  responsibleRanking: [],
  summary: {
    delayedIssueCount: 0,
    estimatedCostImpact: 0,
    highSeverityCount: 0,
    issueCount: 0,
    missingProductCount: 0,
    paymentProofIssueCount: 0,
    postDispatchIssueCount: 0,
    preDispatchIssueCount: 0,
    substitutionCount: 0,
  },
};

const operationalSlaReport: OperationalSlaReport = {
  generatedAt: now.toISOString(),
  lines: [],
  summary: {
    breachedCount: 0,
    dueSoonCount: 0,
    estimatedPenalty: 0,
    flowCount: 0,
    healthyCount: 0,
  },
};

test('goals and bonuses calculate progress by role and store', () => {
  const customers = buildCustomerCrmInsights({
    now,
    orders,
    profiles: {
      '987654321': {
        displayName: 'Cliente Meta',
        lastContactedAt: '2026-05-27T09:00:00.000Z',
        phone: '987654321',
        updatedAt: '2026-05-27T09:00:00.000Z',
      },
    },
  });
  const report = buildGoalsBonusesReport({
    cashClosures: [cashClosure],
    customers,
    fallbackMargin: 0.3,
    now,
    orderQualityReport,
    operationalSlaReport,
    orders,
    products: [product],
    teamMembers,
  });
  const seller = report.lines.find((line) => line.email === 'ventas@mayda.local');

  assert.equal(report.summary.memberCount, 2);
  assert.equal(report.summary.eligibleCount >= 1, true);
  assert.equal((seller?.score ?? 0) >= 85, true);
  assert.equal((seller?.bonusAmount ?? 0) > 0, true);
  assert.equal((seller?.sales.progress ?? 0) >= 1, true);
  assert.equal((seller?.quality.progress ?? 0) >= 1, true);
});
