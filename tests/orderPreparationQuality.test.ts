import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import {
  buildPreparationQualityReport,
  createOrderPreparationRecord,
  emptyPreparationChecklist,
  isOrderPreparedForReady,
} from '../packages/shared/src/utils/orderPreparationQuality';

const order: AdminOrder = {
  createdAt: '2026-05-22T08:00:00.000Z',
  customerAddress: 'Av. Principal',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-PREP',
  items: [
    { price: 90, productId: 'prd-1', productName: 'Arroz', quantity: 2 },
    { price: 40, productId: 'prd-2', productName: 'Aceite', quantity: 1 },
  ],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'confirmed',
  total: 220,
};

test('order preparation requires products, quantities and payment before ready', () => {
  const incomplete = createOrderPreparationRecord({
    input: {
      checklist: { ...emptyPreparationChecklist(), productsConfirmed: true },
      orderId: order.id,
      preparedBy: 'ana@appmayda.test',
    },
    now: new Date('2026-05-22T10:00:00.000Z'),
  });
  const complete = createOrderPreparationRecord({
    input: {
      checklist: {
        paymentConfirmed: true,
        productsConfirmed: true,
        quantitiesConfirmed: true,
      },
      orderId: order.id,
      photoUri: ' file:///pedido-listo.jpg ',
      preparedBy: 'ana@appmayda.test',
    },
    now: new Date('2026-05-22T10:05:00.000Z'),
    previousRecord: incomplete,
  });

  assert.equal(isOrderPreparedForReady([incomplete], order.id), false);
  assert.equal(isOrderPreparedForReady([complete], order.id), true);
  assert.equal(complete.createdAt, incomplete.createdAt);
  assert.equal(complete.photoUri, 'file:///pedido-listo.jpg');
});

test('preparation quality report measures errors by preparer and product from claims', () => {
  const preparation = createOrderPreparationRecord({
    input: {
      checklist: {
        paymentConfirmed: true,
        productsConfirmed: true,
        quantitiesConfirmed: true,
      },
      orderId: order.id,
      preparedBy: 'ana@appmayda.test',
    },
    now: new Date('2026-05-22T10:00:00.000Z'),
  });
  const qualityClaim = createOrderClaim({
    input: { id: 'claim-quality', orderId: order.id, reason: 'missing_item' },
    now: new Date('2026-05-22T11:00:00.000Z'),
    order,
  });
  const paymentClaim = createOrderClaim({
    input: { id: 'claim-payment', orderId: order.id, reason: 'payment_issue' },
    now: new Date('2026-05-22T11:05:00.000Z'),
    order,
  });
  const report = buildPreparationQualityReport({
    claims: [qualityClaim, paymentClaim],
    orders: [order],
    preparations: [preparation],
  });

  assert.equal(report.preparedCount, 1);
  assert.equal(report.errorCount, 1);
  assert.equal(report.byPreparer[0]?.key, 'ana@appmayda.test');
  assert.equal(report.byPreparer[0]?.errorCount, 1);
  assert.equal(report.byProduct.find((line) => line.key === 'prd-1')?.errorCount, 2);
  assert.equal(report.byProduct.find((line) => line.key === 'prd-2')?.errorCount, 1);
});
