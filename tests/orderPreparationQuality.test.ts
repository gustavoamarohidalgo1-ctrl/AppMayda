import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import {
  buildPickPackDispatchReport,
  buildPreparationQualityReport,
  createPreparationChecklistFromOrder,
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
        productLines: [
          {
            checkedQuantity: 2,
            confirmed: true,
            expectedQuantity: 2,
            missingQuantity: 0,
            productId: 'prd-1',
            productName: 'Arroz',
            scannedCode: 'prd-1',
          },
          {
            checkedQuantity: 1,
            confirmed: true,
            expectedQuantity: 1,
            missingQuantity: 0,
            productId: 'prd-2',
            productName: 'Aceite',
          },
        ],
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

test('order preparation checklist tracks product lines, missing items and substitutions', () => {
  const checklist = createPreparationChecklistFromOrder(order, {
    ...emptyPreparationChecklist(),
    paymentConfirmed: true,
    productLines: [
      {
        checkedQuantity: 1,
        confirmed: false,
        expectedQuantity: 2,
        missingQuantity: 1,
        productId: 'prd-1',
        productName: 'Arroz',
        substitutedWith: 'Fideo',
      },
    ],
    productsConfirmed: false,
    quantitiesConfirmed: false,
  });
  const preparation = createOrderPreparationRecord({
    input: {
      checklist,
      orderId: order.id,
      preparedBy: 'ana@appmayda.test',
    },
    now: new Date('2026-05-22T10:00:00.000Z'),
  });
  const report = buildPreparationQualityReport({
    claims: [],
    orders: [order],
    preparations: [preparation],
  });

  assert.equal(checklist.productLines?.length, 2);
  assert.equal(isOrderPreparedForReady([preparation], order.id), false);
  assert.equal(report.missingProductCount, 1);
  assert.equal(report.substitutionCount, 1);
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

test('pick pack dispatch report tracks stages, deadlines, evidence and exceptions', () => {
  const preparation = createOrderPreparationRecord({
    input: {
      checklist: {
        paymentConfirmed: true,
        productLines: [
          {
            checkedQuantity: 2,
            confirmed: true,
            expectedQuantity: 2,
            missingQuantity: 0,
            productId: 'prd-1',
            productName: 'Arroz',
          },
          {
            checkedQuantity: 1,
            confirmed: true,
            expectedQuantity: 1,
            missingQuantity: 0,
            productId: 'prd-2',
            productName: 'Aceite',
          },
        ],
        productsConfirmed: true,
        quantitiesConfirmed: true,
      },
      deliveryEvidenceUri: 'file:///entrega.jpg',
      orderId: order.id,
      photoUri: 'file:///preparado.jpg',
      preparedBy: 'ana@appmayda.test',
    },
    now: new Date('2026-05-22T08:20:00.000Z'),
  });
  const blockedPreparation = createOrderPreparationRecord({
    input: {
      checklist: createPreparationChecklistFromOrder(order, {
        ...emptyPreparationChecklist(),
        productLines: [
          {
            checkedQuantity: 1,
            confirmed: false,
            expectedQuantity: 2,
            missingQuantity: 1,
            productId: 'prd-1',
            productName: 'Arroz',
          },
        ],
      }),
      orderId: 'MYD-BLOCK',
      preparedBy: 'luis@appmayda.test',
    },
    now: new Date('2026-05-22T08:10:00.000Z'),
  });
  const report = buildPickPackDispatchReport({
    now: new Date('2026-05-22T09:40:00.000Z'),
    orders: [
      { ...order, id: order.id, status: 'ready' },
      { ...order, id: 'MYD-PICK', status: 'pending' },
      { ...order, id: 'MYD-BLOCK', status: 'confirmed' },
    ],
    preparations: [preparation, blockedPreparation],
  });

  assert.equal(report.summary.dispatchCount, 1);
  assert.equal(report.summary.pickCount, 1);
  assert.equal(report.summary.blockedCount, 1);
  assert.equal(report.summary.deliveryEvidenceCount, 1);
  assert.equal(report.summary.preparationEvidenceCount, 1);
  assert.equal(report.queues.dispatch[0]?.responsible, 'Sin repartidor');
  assert.equal(report.queues.blocked[0]?.blocker, 'Faltantes o sustituciones sin aprobar.');
});
