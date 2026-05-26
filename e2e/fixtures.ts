import type { Page } from '@playwright/test';

const imageUrl =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lwz4VwAAAABJRU5ErkJggg==';

export const e2eProducts = [
  {
    active: true,
    categoryId: 'groceries',
    description: 'Bolsa familiar de arroz seleccionado para la semana.',
    id: 'p-001',
    imageUrl,
    minStock: 8,
    name: 'Arroz extra 5 kg',
    oldPrice: 21.9,
    price: 18.9,
    rating: 4.8,
    soldCount: 86,
    stock: 16,
    tag: 'Popular',
    unit: 'bolsa',
  },
  {
    active: true,
    categoryId: 'groceries',
    description: 'Aceite para cocina diaria.',
    id: 'p-002',
    imageUrl,
    minStock: 8,
    name: 'Aceite vegetal 1 L',
    price: 8.5,
    rating: 4.7,
    soldCount: 52,
    stock: 21,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'drinks',
    description: 'Botella de 3 litros.',
    id: 'p-003',
    imageUrl,
    minStock: 6,
    name: 'Gaseosa familiar',
    oldPrice: 12.5,
    price: 11,
    rating: 4.6,
    soldCount: 39,
    stock: 10,
    tag: 'Oferta',
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'cleaning',
    description: 'Detergente en polvo.',
    id: 'p-005',
    imageUrl,
    minStock: 5,
    name: 'Detergente 800 g',
    price: 7.8,
    rating: 4.7,
    soldCount: 41,
    stock: 18,
    unit: 'bolsa',
  },
];

export const e2ePromotions = {
  bannerText: 'Ahorra en productos esenciales y confirma tu pedido por WhatsApp.',
  bannerTitle: 'Ofertas E2E',
  combos: [],
  coupon: {
    active: true,
    code: 'MAYDA5',
    discountAmount: 5,
    minAmount: 45,
  },
  featuredProductIds: ['p-001'],
  offerProductIds: ['p-003'],
  offerSchedule: {
    active: true,
    endDate: '',
    label: 'Campana vigente',
    startDate: '',
  },
};

export const e2eCustomerProfile = {
  address: 'Av. Pruebas 123',
  addressReference: 'Puerta azul',
  deliveryWindow: '15:00 - 19:00',
  deliveryZoneId: 'standard',
  name: 'Cliente E2E',
  note: '',
  paymentTiming: 'onDelivery',
  phone: '987654321',
};

export const e2eSavedOrders = [
  {
    couponCode: 'MAYDA5',
    createdAt: '2026-05-20T15:00:00.000Z',
    customer: e2eCustomerProfile,
    deliveryFee: 5,
    deliveryMethod: 'delivery',
    discount: 5,
    id: 'MYD-E2E-OLD',
    items: [
      { price: 18.9, productId: 'p-001', productName: 'Arroz extra 5 kg', quantity: 1 },
      { price: 8.5, productId: 'p-002', productName: 'Aceite vegetal 1 L', quantity: 1 },
    ],
    paymentMethod: 'Yape',
    paymentStatus: 'pending',
    status: 'pending',
    subtotal: 27.4,
    syncStatus: 'synced',
    total: 27.4,
  },
];

export const e2eAdminOrders = [
  {
    createdAt: '2026-05-20T15:00:00.000Z',
    customerAddress: 'Av. Pruebas 123',
    customerName: 'Cliente E2E',
    customerPhone: '987654321',
    deliveryFee: 5,
    deliveryMethod: 'delivery',
    deliveryWindow: '15:00 - 19:00',
    deliveryZoneId: 'standard',
    discount: 0,
    id: 'MYD-E2E-ADMIN',
    items: [
      { price: 18.9, productId: 'p-001', productName: 'Arroz extra 5 kg', quantity: 1 },
    ],
    paymentMethod: 'Efectivo',
    paymentStatus: 'pending',
    paymentTiming: 'onDelivery',
    status: 'pending',
    subtotal: 18.9,
    syncStatus: 'local',
    total: 23.9,
  },
];

export const seedClientStorage = async (
  page: Page,
  {
    orders = [],
    products = e2eProducts,
  }: {
    orders?: unknown[];
    products?: unknown[];
  } = {},
) => {
  await page.addInitScript(({ nextOrders, nextProducts, promotions }) => {
    window.localStorage.clear();
    window.localStorage.setItem('@appmayda/admin-products', JSON.stringify(nextProducts));
    window.localStorage.setItem('@appmayda/customer-orders', JSON.stringify(nextOrders));
    window.localStorage.setItem('@appmayda/customer-profile', JSON.stringify(null));
    window.localStorage.setItem('@appmayda/promotions', JSON.stringify(promotions));
  }, { nextOrders: orders, nextProducts: products, promotions: e2ePromotions });
};

export const seedAdminStorage = async (page: Page) => {
  await page.addInitScript(({ orders, products }) => {
    window.localStorage.clear();
    window.localStorage.setItem('@appmayda/admin-products', JSON.stringify(products));
    window.localStorage.setItem('@appmayda/admin-orders', JSON.stringify(orders));
  }, { orders: e2eAdminOrders, products: e2eProducts });
};

export const mockSupabaseForClientLookup = async (page: Page) => {
  await page.route('**/rest/v1/**', async (route) => {
    if (route.request().url().includes('/rpc/get_customer_order_status')) {
      await route.fulfill({
        body: JSON.stringify([
          {
            address_reference: 'Porton verde',
            client_created_at: '2026-05-20T16:25:00.000Z',
            created_at: '2026-05-20T16:30:00.000Z',
            customer_address: 'Av. Consulta 456',
            customer_name: 'Cliente Consulta',
            customer_phone: '999888777',
            delivery_fee: 5,
            delivery_method: 'delivery',
            delivery_window: 'Lo antes posible',
            discount_amount: 0,
            id: 'MYD-E2E-LOOKUP',
            items: [
              { price: 18.9, product_id: 'p-001', product_name: 'Arroz extra 5 kg', quantity: 1 },
            ],
            payment_method: 'Yape',
            payment_status: 'pending',
            payment_timing: 'now',
            status: 'confirmed',
            subtotal: 18.9,
            total: 23.9,
          },
        ]),
        contentType: 'application/json',
        status: 200,
      });
      return;
    }

    await route.fulfill({
      body: JSON.stringify({ message: 'E2E fallback keeps local data active.' }),
      contentType: 'application/json',
      status: 503,
    });
  });
};

export const acceptDialogs = (page: Page) => {
  page.on('dialog', async (dialog) => {
    await dialog.accept();
  });
};
