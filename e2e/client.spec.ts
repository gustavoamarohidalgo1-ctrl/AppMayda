import { expect, test, type Page } from '@playwright/test';
import {
  acceptDialogs,
  e2ePaymentProofImageBase64,
  e2eProducts,
  e2eSavedOrders,
  mockSupabaseForClientLookup,
  mockSupabaseForClientOrderSync,
  mockSupabaseForClientPaymentProofOrder,
  seedClientStorage,
} from './fixtures';

type CustomerOrderStorageState = {
  customerOrderCreateOutboxCount: number;
  hasPaymentProofLocalUri: boolean;
  orderCount: number;
  orderIds: string[];
  paymentMethod?: string;
  paymentOperationNumber?: string;
  paymentProofImageUrl?: string;
  paymentProofOutboxErrors: string[];
  paymentProofOutboxCount: number;
  paymentProofOutboxStatuses: string[];
  paymentProofUploadKey?: string;
  paymentProofUploadStatus?: string;
  syncStatus?: string;
};

const readCustomerOrderStorageState = async (page: Page) =>
  page.evaluate((): CustomerOrderStorageState => {
    const orders = JSON.parse(window.localStorage.getItem('@appmayda/customer-orders') ?? '[]') as Array<{
      id?: string;
      paymentMethod?: string;
      paymentOperationNumber?: string;
      paymentProofImageUrl?: string;
      paymentProofLocalUri?: string;
      paymentProofUploadKey?: string;
      paymentProofUploadStatus?: string;
      syncStatus?: string;
    }>;
    const outbox = JSON.parse(window.localStorage.getItem('@appmayda/outbox-v2') ?? '[]') as Array<{
      actionType?: string;
      lastError?: string;
      status?: string;
    }>;
    const proofOutboxEntries = outbox.filter((entry) => entry.actionType === 'customer_payment_proof_upload');

    return {
      customerOrderCreateOutboxCount: outbox.filter((entry) => entry.actionType === 'customer_order_create').length,
      hasPaymentProofLocalUri: Boolean(orders[0]?.paymentProofLocalUri),
      orderCount: orders.length,
      orderIds: orders.map((order) => order.id ?? ''),
      paymentMethod: orders[0]?.paymentMethod,
      paymentOperationNumber: orders[0]?.paymentOperationNumber,
      paymentProofImageUrl: orders[0]?.paymentProofImageUrl,
      paymentProofOutboxCount: proofOutboxEntries.length,
      paymentProofOutboxErrors: proofOutboxEntries.map((entry) => entry.lastError ?? ''),
      paymentProofOutboxStatuses: proofOutboxEntries.map((entry) => entry.status ?? ''),
      paymentProofUploadKey: orders[0]?.paymentProofUploadKey,
      paymentProofUploadStatus: orders[0]?.paymentProofUploadStatus,
      syncStatus: orders[0]?.syncStatus,
    };
  });

const fillYapePaymentProofCheckout = async (
  page: Page,
  {
    address = 'Av. Comprobante 456',
    name = 'Cliente Pago E2E',
    operationNumber = '845219',
  }: {
    address?: string;
    name?: string;
    operationNumber?: string;
  } = {},
) => {
  await page.getByTestId('add-product-p-001').click();
  await page.getByTestId('tab-cart').click();
  await page.getByTestId('cart-continue-button').click();
  await page.getByTestId('checkout-name-input').fill(name);
  await page.getByTestId('checkout-phone-input').fill('987654321');
  await page.getByTestId('checkout-address-input').fill(address);
  await page.getByTestId('checkout-address-reference-input').fill('Tercer piso');
  await page.getByTestId('checkout-payment-method-yape').click();
  await page.getByTestId('checkout-payment-timing-now').click();
  await page.getByTestId('payment-operation-number-input').fill(operationNumber);

  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByTestId('payment-proof-pick-button').click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles({
    buffer: Buffer.from(e2ePaymentProofImageBase64, 'base64'),
    mimeType: 'image/png',
    name: 'comprobante-yape.png',
  });

  await expect(page.getByTestId('payment-proof-preview')).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  acceptDialogs(page);
  await mockSupabaseForClientLookup(page);
});

test('cliente completa catalogo -> carrito -> cupon -> checkout', async ({ page }) => {
  await seedClientStorage(page);
  await page.goto('/');

  await expect(page.getByTestId('tab-cart')).toBeVisible();
  await page.getByTestId('add-product-p-001').click();
  await page.getByTestId('add-product-p-001').click();
  await page.getByTestId('add-product-p-002').click();
  await page.getByTestId('add-product-p-003').click();
  await page.getByTestId('tab-cart').click();

  await expect(page.getByText('Pedido en curso')).toBeVisible();
  await expect(page.getByText('Cupon manual')).toBeVisible();
  await page.getByTestId('coupon-input').fill('MAYDA5');
  await page.getByTestId('coupon-apply-button').click();
  await expect(page.getByText('Descuento aplicado: S/ 5.00')).toBeVisible();

  await page.getByTestId('cart-continue-button').click();
  await expect(page.getByText('Checkout')).toBeVisible();
  await page.getByTestId('checkout-name-input').fill('Cliente E2E');
  await page.getByTestId('checkout-phone-input').fill('987654321');
  await page.getByTestId('checkout-address-input').fill('Av. Pruebas 123');
  await page.getByTestId('checkout-address-reference-input').fill('Puerta azul');

  await expect(page.getByTestId('checkout-submit-button')).toContainText('Enviar pedido por WhatsApp');
});

test('cliente sube comprobante Yape con upload firmado y adjunto remoto', async ({ page }) => {
  const paymentProofMock = await mockSupabaseForClientPaymentProofOrder(page);

  await seedClientStorage(page);
  await page.goto('/');

  await fillYapePaymentProofCheckout(page);
  await page.getByTestId('checkout-submit-button').click();

  await expect(page.getByText('Pedido preparado')).toBeVisible();
  await expect(page.getByText('Operacion 845219')).toBeVisible();
  await expect.poll(() => readCustomerOrderStorageState(page)).toMatchObject({
    customerOrderCreateOutboxCount: 0,
    hasPaymentProofLocalUri: false,
    orderCount: 1,
    paymentMethod: 'Yape',
    paymentOperationNumber: '845219',
    paymentProofOutboxCount: 0,
    paymentProofUploadStatus: 'uploaded',
    syncStatus: 'synced',
  });

  const storageState = await readCustomerOrderStorageState(page);

  expect(storageState.paymentProofImageUrl).toBe(paymentProofMock.signedUploadRequests[0].objectPath);
  expect(paymentProofMock.createdOrderIds).toHaveLength(1);
  expect(paymentProofMock.signedUploadRequests).toHaveLength(1);
  expect(paymentProofMock.signedUploadRequests[0].idempotencyKey).toBe(storageState.paymentProofUploadKey);
  expect(paymentProofMock.uploadedObjectPaths).toEqual([paymentProofMock.signedUploadRequests[0].objectPath]);
  expect(paymentProofMock.attachedProofs).toEqual([
    expect.objectContaining({
      orderId: paymentProofMock.createdOrderIds[0],
      phone: '987654321',
      remotePath: paymentProofMock.signedUploadRequests[0].objectPath,
    }),
  ]);
});

test('cliente reintenta comprobante Yape fallido y lo deja uploaded', async ({ page }) => {
  const paymentProofMock = await mockSupabaseForClientPaymentProofOrder(page, {
    failUploadAttempts: 1,
  });

  await seedClientStorage(page);
  await page.goto('/');

  await fillYapePaymentProofCheckout(page, {
    address: 'Av. Retry 789',
    name: 'Cliente Retry E2E',
    operationNumber: '845220',
  });
  await page.getByTestId('checkout-submit-button').click();

  await expect(page.getByText('Pedido preparado')).toBeVisible();
  await expect(page.getByText('Operacion 845220')).toBeVisible();
  await expect.poll(() => readCustomerOrderStorageState(page)).toMatchObject({
    customerOrderCreateOutboxCount: 0,
    hasPaymentProofLocalUri: true,
    orderCount: 1,
    paymentMethod: 'Yape',
    paymentOperationNumber: '845220',
    paymentProofOutboxCount: 1,
    paymentProofOutboxStatuses: ['failed'],
    paymentProofUploadStatus: 'queued',
    syncStatus: 'synced',
  });

  const failedState = await readCustomerOrderStorageState(page);

  expect(failedState.paymentProofOutboxErrors[0]).toContain('E2E signed upload unavailable');
  expect(paymentProofMock.failedUploadAttempts).toBe(1);
  expect(paymentProofMock.uploadAttempts).toBe(1);
  expect(paymentProofMock.attachedProofs).toHaveLength(0);

  await page.getByText('Hacer otro pedido').click();
  await page.getByTestId('tab-orders').click();
  await page.getByText('Reintentar ahora').click();

  await expect.poll(() => readCustomerOrderStorageState(page)).toMatchObject({
    hasPaymentProofLocalUri: false,
    orderCount: 1,
    paymentProofOutboxCount: 0,
    paymentProofUploadStatus: 'uploaded',
    syncStatus: 'synced',
  });

  const uploadedState = await readCustomerOrderStorageState(page);

  expect(uploadedState.paymentProofImageUrl).toBe(paymentProofMock.signedUploadRequests[0].objectPath);
  expect(paymentProofMock.uploadAttempts).toBe(2);
  expect(new Set(paymentProofMock.signedUploadRequests.map((request) => request.objectPath)).size).toBe(1);
  expect(paymentProofMock.uploadedObjectPaths).toEqual([paymentProofMock.signedUploadRequests[0].objectPath]);
  expect(paymentProofMock.attachedProofs).toEqual([
    expect.objectContaining({
      orderId: paymentProofMock.createdOrderIds[0],
      phone: '987654321',
      remotePath: paymentProofMock.signedUploadRequests[0].objectPath,
    }),
  ]);
});

test('cliente reintenta comprobante ya subido sin duplicar objeto ni adjunto', async ({ page }) => {
  const paymentProofMock = await mockSupabaseForClientPaymentProofOrder(page, {
    failAttachAttempts: 1,
  });

  await seedClientStorage(page);
  await page.goto('/');

  await fillYapePaymentProofCheckout(page, {
    address: 'Av. Idempotencia 321',
    name: 'Cliente Idempotencia E2E',
    operationNumber: '845221',
  });
  await page.getByTestId('checkout-submit-button').click();

  await expect(page.getByText('Pedido preparado')).toBeVisible();
  await expect(page.getByText('Operacion 845221')).toBeVisible();
  await expect.poll(() => readCustomerOrderStorageState(page)).toMatchObject({
    hasPaymentProofLocalUri: true,
    orderCount: 1,
    paymentProofOutboxCount: 1,
    paymentProofOutboxStatuses: ['failed'],
    paymentProofUploadStatus: 'queued',
    syncStatus: 'synced',
  });

  const failedState = await readCustomerOrderStorageState(page);

  expect(failedState.paymentProofOutboxErrors[0]).toContain('E2E attach payment proof unavailable');
  expect(paymentProofMock.failedAttachAttempts).toBe(1);
  expect(paymentProofMock.uploadAttempts).toBe(1);
  expect(paymentProofMock.uploadedObjectPaths).toEqual([paymentProofMock.signedUploadRequests[0].objectPath]);
  expect(paymentProofMock.attachedProofs).toHaveLength(0);

  await page.getByText('Hacer otro pedido').click();
  await page.getByTestId('tab-orders').click();
  await page.getByText('Reintentar ahora').click();

  await expect.poll(() => readCustomerOrderStorageState(page)).toMatchObject({
    hasPaymentProofLocalUri: false,
    orderCount: 1,
    paymentProofOutboxCount: 0,
    paymentProofUploadStatus: 'uploaded',
    syncStatus: 'synced',
  });

  const uploadedState = await readCustomerOrderStorageState(page);

  expect(uploadedState.paymentProofImageUrl).toBe(paymentProofMock.signedUploadRequests[0].objectPath);
  expect(paymentProofMock.alreadyUploadedResponses).toBe(1);
  expect(paymentProofMock.duplicateUploadAttempts).toBe(0);
  expect(paymentProofMock.uploadAttempts).toBe(1);
  expect(paymentProofMock.attachAttempts).toBe(2);
  expect(paymentProofMock.attachedProofs).toEqual([
    expect.objectContaining({
      orderId: paymentProofMock.createdOrderIds[0],
      phone: '987654321',
      remotePath: paymentProofMock.signedUploadRequests[0].objectPath,
    }),
  ]);
});

test('cliente repite pedido anterior y recibe reemplazos para productos sin stock', async ({ page }) => {
  const productsWithOutOfStockRice = e2eProducts.map((product) =>
    product.id === 'p-001' ? { ...product, stock: 0 } : product,
  );

  await seedClientStorage(page, {
    orders: e2eSavedOrders,
    products: productsWithOutOfStockRice,
  });
  await page.goto('/');
  await page.getByTestId('tab-orders').click();

  await expect(page.getByTestId('repeat-order-MYD-E2E-OLD')).toBeVisible();
  await page.getByTestId('repeat-order-MYD-E2E-OLD').click();

  await expect(page.getByText('Reemplazos')).toBeVisible();
  await expect(page.getByText('En lugar de Arroz extra 5 kg')).toBeVisible();
  await expect(page.getByTestId('replacement-suggestions-panel')).toContainText('Aceite vegetal 1 L');
});

test('cliente consulta estado por ID y telefono', async ({ page }) => {
  await seedClientStorage(page);
  await page.goto('/');
  await page.getByTestId('tab-orders').click();

  await page.getByTestId('lookup-order-id-input').fill('MYD-E2E-LOOKUP');
  await page.getByTestId('lookup-phone-input').fill('999888777');
  await page.getByTestId('lookup-submit-button').click();

  await expect(page.getByText('Pedido MYD-E2E-LOOKUP agregado a tu historial.')).toBeVisible();
  await expect(page.getByTestId('saved-order-card-MYD-E2E-LOOKUP')).toContainText('MYD-E2E-LOOKUP');
  await expect(page.getByTestId('saved-order-card-MYD-E2E-LOOKUP')).toContainText('Confirmado');
});

test('cliente guarda pedido offline y lo sincroniza online sin duplicarlo', async ({ context, page }) => {
  let canCreateOrder = false;
  const syncedOrderIds: string[] = [];

  await mockSupabaseForClientOrderSync(page, {
    canCreateOrder: () => canCreateOrder,
    onCreateOrderSynced: (orderId) => {
      syncedOrderIds.push(orderId);
    },
  });
  await seedClientStorage(page);
  await page.goto('/');

  await page.getByTestId('add-product-p-001').click();
  await page.getByTestId('tab-cart').click();
  await page.getByTestId('cart-continue-button').click();
  await page.getByTestId('checkout-name-input').fill('Cliente Offline E2E');
  await page.getByTestId('checkout-phone-input').fill('987654321');
  await page.getByTestId('checkout-address-input').fill('Av. Offline 321');
  await page.getByTestId('checkout-address-reference-input').fill('Casa de prueba');

  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.getByTestId('checkout-submit-button').click();

  await expect(page.getByText('Pedido preparado')).toBeVisible();
  await expect(page.getByText('Guardado localmente. Se sincronizara cuando vuelva la conexion.')).toBeVisible();
  await expect.poll(() => readCustomerOrderStorageState(page)).toMatchObject({
    customerOrderCreateOutboxCount: 1,
    orderCount: 1,
    syncStatus: 'queued',
  });

  canCreateOrder = true;
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.getByText('Hacer otro pedido').click();
  await page.getByTestId('tab-orders').click();
  await page.getByText('Reintentar ahora').click();

  await expect.poll(() => readCustomerOrderStorageState(page)).toMatchObject({
    customerOrderCreateOutboxCount: 0,
    orderCount: 1,
    syncStatus: 'synced',
  });
  await expect(page.getByText('Sin pendientes de sincronizacion')).toBeVisible();
  expect(syncedOrderIds).toHaveLength(1);
  expect(new Set(syncedOrderIds).size).toBe(1);
});
