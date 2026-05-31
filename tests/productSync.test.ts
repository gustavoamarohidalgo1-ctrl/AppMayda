import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createProductPatchRpcBody,
  fromSupabaseProductRow,
  isProductConcurrencyError,
  toSupabaseProductPatch,
  toSupabaseProductRow,
} from '../packages/shared/src/utils/productSync';
import type { Product } from '../packages/shared/src/types/shop';

test('product patch RPC body uses snake_case and expected updated_at', () => {
  assert.deepEqual(
    createProductPatchRpcBody({
      expectedUpdatedAt: '2026-05-21T15:00:00.000Z',
      patch: {
        active: false,
        archivedAt: '2026-05-21T16:00:00.000Z',
        archivedBy: 'owner@appmayda.test',
        archiveReason: 'Producto descontinuado',
        categoryId: 'pantry',
        cost: undefined,
        minStock: 8,
        oldPrice: undefined,
        price: 12.5,
        tag: undefined,
      },
      productId: 'p-001',
    }),
    {
      expected_updated_at_input: '2026-05-21T15:00:00.000Z',
      patch_input: {
        active: false,
        archived_at: '2026-05-21T16:00:00.000Z',
        archived_by: 'owner@appmayda.test',
        archive_reason: 'Producto descontinuado',
        category_id: 'pantry',
        cost: null,
        min_stock: 8,
        old_price: null,
        price: 12.5,
        tag: null,
      },
      product_id_input: 'p-001',
    },
  );
});

test('product row conversion keeps updatedAt from Supabase', () => {
  const product: Product = {
    active: true,
    categoryId: 'pantry',
    cost: 5,
    description: 'Rice',
    id: 'p-001',
    imageUrl: 'rice.png',
    minStock: 4,
    name: 'Rice',
    price: 8,
    stock: 10,
    unit: 'kg',
    archivedAt: '2026-05-21T14:00:00.000Z',
    archivedBy: 'owner@appmayda.test',
    archiveReason: 'Prueba',
    barcode: '4006381333931',
    updatedAt: '2026-05-21T15:00:00.000Z',
  };

  assert.equal(toSupabaseProductRow(product).category_id, 'pantry');
  assert.equal(toSupabaseProductRow(product).min_stock, 4);
  assert.equal(toSupabaseProductRow(product).archived_at, '2026-05-21T14:00:00.000Z');
  assert.equal(toSupabaseProductRow(product).barcode, '4006381333931');
  assert.equal(
    fromSupabaseProductRow({
      ...toSupabaseProductRow(product),
      updated_at: '2026-05-21T15:02:00.000Z',
    }).updatedAt,
    '2026-05-21T15:02:00.000Z',
  );
  assert.equal(fromSupabaseProductRow(toSupabaseProductRow(product)).archiveReason, 'Prueba');
  assert.equal(fromSupabaseProductRow(toSupabaseProductRow(product)).barcode, '4006381333931');
});

test('product concurrency errors are detected before queuing unsafe edits', () => {
  assert.equal(isProductConcurrencyError(new Error('product_changed_since_loaded')), true);
  assert.equal(isProductConcurrencyError(new Error('product_not_found')), true);
  assert.equal(isProductConcurrencyError(new Error('Network request failed')), false);
  assert.deepEqual(toSupabaseProductPatch({ barcode: undefined, name: 'Aceite', unit: 'botella' }), {
    barcode: null,
    name: 'Aceite',
    unit: 'botella',
  });
});
