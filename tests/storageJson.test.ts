import assert from 'node:assert/strict';
import test from 'node:test';

import { parseJsonValue } from '../packages/shared/src/utils/storageJson';

test('safe JSON parser returns fallback for missing values', () => {
  assert.deepEqual(parseJsonValue(null, []), {
    ok: true,
    value: [],
  });
});

test('safe JSON parser reads valid JSON', () => {
  assert.deepEqual(parseJsonValue('{"cart":[{"productId":"p-001","quantity":2}]}', { cart: [] }), {
    ok: true,
    value: {
      cart: [
        {
          productId: 'p-001',
          quantity: 2,
        },
      ],
    },
  });
});

test('safe JSON parser reports invalid JSON without throwing', () => {
  const result = parseJsonValue('{bad json', { recovered: true });

  assert.equal(result.ok, false);
  assert.deepEqual(result.value, { recovered: true });
  assert.equal(result.error instanceof Error, true);
});
