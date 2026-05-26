import { DEFAULT_DELIVERY_ZONE_ID } from '../config/business';
import type { CheckoutForm } from '../types/shop';

export const initialCheckoutForm: CheckoutForm = {
  name: '',
  phone: '',
  address: '',
  addressReference: '',
  deliveryZoneId: DEFAULT_DELIVERY_ZONE_ID,
  deliveryWindow: 'Lo antes posible',
  note: '',
  paymentTiming: 'onDelivery',
};

export const normalizeCheckoutProfile = (profile: Partial<CheckoutForm>): CheckoutForm => ({
  ...initialCheckoutForm,
  ...profile,
  address: profile.address ?? '',
  addressReference: profile.addressReference ?? '',
  deliveryZoneId: profile.deliveryZoneId || DEFAULT_DELIVERY_ZONE_ID,
  deliveryWindow: profile.deliveryWindow || initialCheckoutForm.deliveryWindow,
  name: profile.name ?? '',
  note: profile.note ?? '',
  paymentTiming: profile.paymentTiming ?? initialCheckoutForm.paymentTiming,
  phone: profile.phone ?? '',
});
