import { expect, test } from '@playwright/test';
import {
  acceptDialogs,
  e2eProducts,
  e2eSavedOrders,
  mockSupabaseForClientLookup,
  seedClientStorage,
} from './fixtures';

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
