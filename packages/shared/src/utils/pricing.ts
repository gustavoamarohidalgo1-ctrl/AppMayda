import { calculateDeliveryFee } from '../config/business';
import type { DeliveryMethod, Product } from '../types/shop';
import type { PromoCoupon } from '../services/promotionService';

export type PricedOrderLine = {
  product: Pick<Product, 'price'>;
  quantity: number;
};

export type CheckoutPricingInput = {
  appliedCouponCode?: string;
  coupon?: PromoCoupon | null;
  deliveryMethod: DeliveryMethod;
  deliveryZoneId: string;
  lines: PricedOrderLine[];
};

export type CheckoutPricing = {
  couponCode?: string;
  discount: number;
  deliveryFee: number;
  subtotal: number;
  total: number;
};

export const calculateCartSubtotal = (lines: PricedOrderLine[]) =>
  lines.reduce((total, line) => total + line.product.price * line.quantity, 0);

export const normalizeCouponCode = (code?: string) => code?.trim().toUpperCase() ?? '';

export const getAppliedCoupon = (coupon: PromoCoupon | null | undefined, appliedCouponCode?: string) => {
  const normalizedAppliedCoupon = normalizeCouponCode(appliedCouponCode);

  if (!coupon?.active || !normalizedAppliedCoupon) {
    return null;
  }

  return normalizedAppliedCoupon === normalizeCouponCode(coupon.code) ? coupon : null;
};

export const calculateCouponDiscount = (
  subtotal: number,
  coupon: PromoCoupon | null | undefined,
  appliedCouponCode?: string,
) => {
  const appliedCoupon = getAppliedCoupon(coupon, appliedCouponCode);

  if (!appliedCoupon || subtotal < appliedCoupon.minAmount) {
    return 0;
  }

  return Math.min(appliedCoupon.discountAmount, subtotal);
};

export const calculateCheckoutPricing = ({
  appliedCouponCode,
  coupon,
  deliveryMethod,
  deliveryZoneId,
  lines,
}: CheckoutPricingInput): CheckoutPricing => {
  const subtotal = calculateCartSubtotal(lines);
  const discount = calculateCouponDiscount(subtotal, coupon, appliedCouponCode);
  const deliveryFee =
    deliveryMethod === 'pickup' ? 0 : calculateDeliveryFee(deliveryZoneId, Math.max(0, subtotal - discount));

  return {
    couponCode: discount > 0 ? normalizeCouponCode(appliedCouponCode) : undefined,
    discount,
    deliveryFee,
    subtotal,
    total: Math.max(0, subtotal - discount + deliveryFee),
  };
};
