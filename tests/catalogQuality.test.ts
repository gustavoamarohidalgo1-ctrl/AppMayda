import assert from 'node:assert/strict';
import test from 'node:test';

import type { Category, Product } from '../packages/shared/src/types/shop';
import { buildCatalogQualityReport } from '../packages/shared/src/utils/catalogQuality';

const categories: Category[] = [
  { accent: '#0f766e', id: 'abarrotes', name: 'Abarrotes' },
];

const baseProduct: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 8,
  description: 'Producto familiar',
  id: 'SKU-1',
  imageUrl: 'https://example.com/product.jpg',
  name: 'Arroz',
  price: 12,
  stock: 0,
  unit: 'bolsa',
};

test('catalog quality report flags duplicates, missing costs, images, suppliers and rotation', () => {
  const report = buildCatalogQualityReport({
    categories,
    products: [
      baseProduct,
      {
        ...baseProduct,
        categoryId: 'sin-categoria',
        cost: undefined,
        description: 'corto',
        id: 'product-2',
        imageUrl: 'image-local',
        name: 'Arroz',
        stock: 5,
      },
    ],
    purchases: [
      {
        clientActionId: 'purchase-action',
        createdAt: '2026-05-28T10:00:00.000Z',
        id: 'purchase-1',
        productId: baseProduct.id,
        productName: baseProduct.name,
        quantity: 10,
        status: 'received',
        supplierName: 'Proveedor A',
        unitCost: 8,
      },
    ],
  });

  assert.equal(report.summary.duplicateCount, 2);
  assert.equal(report.summary.missingCostCount, 1);
  assert.equal(report.summary.brokenImageCount, 1);
  assert.equal(report.summary.invalidCategoryCount, 1);
  assert.equal(report.summary.supplierMissingCount, 1);
  assert.equal(report.summary.noRotationCount, 1);
});
