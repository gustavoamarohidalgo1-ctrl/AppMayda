import { expect, test } from '@playwright/test';
import { mockSupabaseForClientLookup, seedClientStorage } from './fixtures';

test('smoke visual cliente renderiza superficies principales', async ({ page }) => {
  await mockSupabaseForClientLookup(page);
  await seedClientStorage(page);
  await page.goto('/');

  await expect(page.getByTestId('tab-catalog')).toBeVisible();
  await expect(page.getByTestId('add-product-p-001')).toBeVisible();

  const rootBox = await page.locator('#root').boundingBox();
  expect(rootBox?.width ?? 0).toBeGreaterThan(300);
  expect(rootBox?.height ?? 0).toBeGreaterThan(500);

  const screenshot = await page.screenshot({ fullPage: false });
  expect(screenshot.byteLength).toBeGreaterThan(20_000);
});
