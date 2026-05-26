import { expect, test } from '@playwright/test';
import { acceptDialogs, seedAdminStorage } from './fixtures';

test.beforeEach(async ({ page }) => {
  acceptDialogs(page);
  await seedAdminStorage(page);
});

test('admin inicia sesion local, cambia estado de pedido y revisa inventario', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByText('Mayda Admin')).toBeVisible();
  await page.getByTestId('admin-local-pin-input').fill('2468');
  await page.getByTestId('admin-login-submit-button').click();

  await expect(page.getByText('Panel local - Dueno')).toBeVisible();
  await page.getByTestId('admin-tab-orders').click();
  await expect(page.getByTestId('admin-order-card-MYD-E2E-ADMIN')).toBeVisible();
  await expect(page.getByTestId('admin-order-card-MYD-E2E-ADMIN')).toContainText('Pendiente');

  await page.getByTestId('admin-order-MYD-E2E-ADMIN-next-status').click();
  await expect(page.getByTestId('admin-order-card-MYD-E2E-ADMIN')).toContainText('Confirmado');

  await page.getByTestId('admin-tab-products').click();
  await expect(page.getByTestId('admin-inventory-reconciliation-panel')).toBeVisible();
  await expect(page.getByText('Stock local, Supabase y movimientos')).toBeVisible();
});
