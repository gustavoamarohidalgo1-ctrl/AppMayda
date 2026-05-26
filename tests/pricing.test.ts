import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateCartSubtotal,
  calculateCheckoutPricing,
  calculateCouponDiscount,
  getAppliedCoupon,
  normalizeCouponCode,
} from '../packages/shared/src/utils/pricing';

const coupon = {
  active: true,
  code: 'mayda5',
  discountAmount: 5,
  minAmount: 45,
};

test('checkout pricing applies coupon, delivery and final total from one source', () => {
  const pricing = calculateCheckoutPricing({
    appliedCouponCode: ' mayda5 ',
    coupon,
    deliveryMethod: 'delivery',
    deliveryZoneId: 'near',
    lines: [
      {
        product: { price: 20 },
        quantity: 2,
      },
      {
        product: { price: 10 },
        quantity: 1,
      },
    ],
  });

  assert.deepEqual(pricing, {
    couponCode: 'MAYDA5',
    deliveryFee: 3,
    discount: 5,
    subtotal: 50,
    total: 48,
  });
});

test('checkout pricing removes delivery fee for pickup', () => {
  const pricing = calculateCheckoutPricing({
    appliedCouponCode: 'MAYDA5',
    coupon,
    deliveryMethod: 'pickup',
    deliveryZoneId: 'standard',
    lines: [{ product: { price: 50 }, quantity: 1 }],
  });

  assert.equal(pricing.deliveryFee, 0);
  assert.equal(pricing.total, 45);
});

test('coupon discount requires active matching code and minimum subtotal', () => {
  assert.equal(normalizeCouponCode(' mayda5 '), 'MAYDA5');
  assert.equal(getAppliedCoupon(coupon, 'MAYDA5')?.code, 'mayda5');
  assert.equal(calculateCouponDiscount(44, coupon, 'MAYDA5'), 0);
  assert.equal(calculateCouponDiscount(50, { ...coupon, active: false }, 'MAYDA5'), 0);
  assert.equal(calculateCouponDiscount(50, coupon, 'OTRO'), 0);
});

test('cart subtotal and coupon discount are capped defensively', () => {
  assert.equal(calculateCartSubtotal([{ product: { price: 4 }, quantity: 2 }]), 8);
  assert.equal(calculateCouponDiscount(8, { ...coupon, discountAmount: 20, minAmount: 0 }, 'MAYDA5'), 8);
});
