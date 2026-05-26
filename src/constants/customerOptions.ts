import type { PaymentMethod, PaymentTiming } from '@appmayda/shared/customer';

export type CatalogSort = 'recommended' | 'popular' | 'priceAsc' | 'priceDesc' | 'offers' | 'stock';

export type CatalogSortOption = {
  label: string;
  value: CatalogSort;
};

export type PaymentTimingOption = {
  description: string;
  label: string;
  value: PaymentTiming;
};

export const paymentMethods: PaymentMethod[] = ['Efectivo', 'Yape', 'Plin'];

export const deliveryWindows = ['Lo antes posible', '9:00 - 12:00', '12:00 - 15:00', '15:00 - 19:00'];

export const paymentTimingOptions: PaymentTimingOption[] = [
  { description: 'Ideal para Yape o Plin', label: 'Pagar ahora', value: 'now' },
  { description: 'Cobro al entregar', label: 'Pagar al recibir', value: 'onDelivery' },
];

export const catalogSortOptions: CatalogSortOption[] = [
  { label: 'Recomendados', value: 'recommended' },
  { label: 'Populares', value: 'popular' },
  { label: 'Menor precio', value: 'priceAsc' },
  { label: 'Mayor precio', value: 'priceDesc' },
  { label: 'Ofertas', value: 'offers' },
  { label: 'En stock', value: 'stock' },
];
