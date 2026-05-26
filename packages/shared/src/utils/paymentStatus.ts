import type { PaymentMethod, PaymentStatus, PaymentTiming } from '../types/shop';

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  pending: 'Pago pendiente',
  review_required: 'Requiere revision',
  verified: 'Pago verificado',
  rejected: 'Pago rechazado',
  refunded: 'Reembolsado',
};

export const paymentStatusOptions: PaymentStatus[] = [
  'pending',
  'review_required',
  'verified',
  'rejected',
  'refunded',
];

export const deriveInitialPaymentStatus = (
  _paymentMethod: PaymentMethod,
  _paymentTiming?: PaymentTiming,
): PaymentStatus => 'pending';

export const normalizePaymentStatus = (
  value: PaymentStatus | string | null | undefined,
  paymentMethod: PaymentMethod,
  paymentTiming?: PaymentTiming,
): PaymentStatus => {
  if (value && paymentStatusOptions.includes(value as PaymentStatus)) {
    return value as PaymentStatus;
  }

  return deriveInitialPaymentStatus(paymentMethod, paymentTiming);
};
