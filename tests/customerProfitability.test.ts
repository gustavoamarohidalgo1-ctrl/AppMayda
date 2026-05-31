import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, Product } from '../packages/shared/src/admin';
import { buildCustomerCrmInsights } from '../packages/shared/src/utils/customerCrm';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import { buildCustomerProfitabilityReport } from '../packages/shared/src/utils/customerProfitability';

const product: Product = {
  active: true,
  categoryId: 'cat',
  cost: 8,
  description: 'Combo',
  id: 'prd-combo',
  imageUrl: 'https://example.com/combo.jpg',
  minStock: 2,
  name: 'Combo',
  price: 20,
  stock: 12,
  unit: 'und',
};

const profitableOrder: AdminOrder = {
  createdAt: '2026-05-20T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Maria',
  customerPhone: '987654321',
  deliveryFee: 5,
  deliveryMethod: 'delivery',
  discount: 2,
  id: 'MYD-PROFIT-1',
  items: [{ price: 20, productId: product.id, productName: product.name, quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  subtotal: 40,
  total: 43,
};

const riskyOrder: AdminOrder = {
  ...profitableOrder,
  customerName: 'Luis',
  customerPhone: '999888777',
  discount: 15,
  id: 'MYD-PROFIT-2',
  total: 25,
};

test('customer profitability calculates real margin by customer and segment', () => {
  const claim = createOrderClaim({
    input: { id: 'claim-profit', orderId: riskyOrder.id, reason: 'wrong_product' },
    now: new Date('2026-05-28T12:00:00.000Z'),
    order: riskyOrder,
  });
  const customers = buildCustomerCrmInsights({
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders: [profitableOrder, riskyOrder],
    profiles: {},
  });
  const report = buildCustomerProfitabilityReport({
    claims: [claim],
    customers,
    fallbackMargin: 0.3,
    products: [product],
  });
  const riskyCustomer = report.customers.find((customer) => customer.phone === '999888777');

  assert.equal(report.summary.customerCount, 2);
  assert.equal(report.summary.profitableCustomerCount >= 1, true);
  assert.equal(report.summary.atRiskCustomerCount >= 1, true);
  assert.equal(report.segments.length > 0, true);
  assert.equal(riskyCustomer?.risk, 'red');
  assert.equal((riskyCustomer?.discountAmount ?? 0) > 0, true);
});
