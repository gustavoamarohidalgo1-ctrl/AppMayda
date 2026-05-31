import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, CashClosure, Product } from '../packages/shared/src/admin';
import { buildLossShrinkageReport } from '../packages/shared/src/utils/lossShrinkage';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import { buildAdvancedOrderQualityReport } from '../packages/shared/src/utils/orderQualityControl';
import type { OrderPreparationRecord } from '../packages/shared/src/utils/orderPreparationQuality';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';

const now = new Date('2026-05-28T12:00:00.000Z');

const stockoutProduct: Product = {
  active: true,
  categoryId: 'cat',
  cost: 6,
  description: 'Stockout',
  id: 'prd-stockout',
  imageUrl: 'https://example.com/stockout.jpg',
  minStock: 4,
  name: 'Producto quiebre',
  price: 15,
  soldCount: 20,
  stock: 0,
  unit: 'und',
};

const slowProduct: Product = {
  ...stockoutProduct,
  id: 'prd-slow',
  name: 'Producto sin rotacion',
  soldCount: 0,
  stock: 10,
};

const order: AdminOrder = {
  createdAt: '2026-05-28T09:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente Merma',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  discount: 20,
  id: 'MYD-LOSS-1',
  items: [{ price: 30, productId: stockoutProduct.id, productName: stockoutProduct.name, quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'refunded',
  paymentTiming: 'now',
  status: 'confirmed',
  subtotal: 60,
  total: 45,
};

const preparation: OrderPreparationRecord = {
  checklist: {
    paymentConfirmed: false,
    productLines: [
      {
        checkedQuantity: 1,
        confirmed: false,
        expectedQuantity: 2,
        missingQuantity: 1,
        productId: stockoutProduct.id,
        productName: stockoutProduct.name,
      },
    ],
    productsConfirmed: true,
    quantitiesConfirmed: true,
  },
  createdAt: '2026-05-28T09:30:00.000Z',
  id: 'prep-loss',
  orderId: order.id,
  preparedBy: 'preparador@mayda.local',
  updatedAt: '2026-05-28T09:45:00.000Z',
};

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: now.toISOString(),
  countedTotal: 80,
  difference: -18,
  expectedTotal: 98,
  id: 'cash-loss',
  notes: '',
  payments: [{ countedTotal: 80, difference: -18, expectedTotal: 98, method: 'Yape' }],
};

test('loss and shrinkage report groups stock, discount, cash and operational losses', () => {
  const claim = createOrderClaim({
    input: { id: 'claim-loss', orderId: order.id, reason: 'damaged_product' },
    now,
    order,
  });
  const paymentReconciliationReport = buildPaymentReconciliationReport([order], { now });
  const orderQualityReport = buildAdvancedOrderQualityReport({
    claims: [claim],
    now,
    orders: [order],
    paymentReconciliationReport,
    preparations: [preparation],
  });
  const report = buildLossShrinkageReport({
    cashClosurePreview,
    claims: [claim],
    orderQualityReport,
    orders: [order],
    paymentReconciliationReport,
    products: [stockoutProduct, slowProduct],
  });

  assert.equal(report.summary.totalLossAmount > 0, true);
  assert.equal(report.summary.stockLossAmount > 0, true);
  assert.equal(report.summary.cashLossAmount > 0, true);
  assert.equal(report.summary.discountLossAmount > 0, true);
  assert.equal(report.summary.operationalLossAmount > 0, true);
  assert.equal(report.lines.some((line) => line.lossType === 'internal_theft_risk'), true);
  assert.equal(report.lines.some((line) => line.lossType === 'preparation_error'), true);
});
