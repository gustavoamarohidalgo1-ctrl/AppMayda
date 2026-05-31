import type { Page } from '@playwright/test';

const imageUrl =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lwz4VwAAAABJRU5ErkJggg==';

export const e2ePaymentProofImageBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lwz4VwAAAABJRU5ErkJggg==';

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

export const e2eAdminPaymentProofOrder = {
  ...e2eAdminOrders[0],
  createdAt: '2026-05-20T17:00:00.000Z',
  customerAddress: 'Av. Comprobante 456',
  customerName: 'Cliente Pago E2E',
  customerPhone: '987654321',
  id: 'MYD-E2E-PROOF-ADMIN',
  paymentMethod: 'Yape',
  paymentOperationNumber: '845219',
  paymentProofImageUrl: 'https://cdn.example.test/proofs/MYD-E2E-PROOF-ADMIN/comprobante-yape.png',
  paymentProofSubmittedAt: '2026-05-20T17:03:00.000Z',
  paymentStatus: 'review_required',
  paymentTiming: 'now',
  syncStatus: 'synced',
};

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

export const seedAdminStorage = async (
  page: Page,
  {
    orders = e2eAdminOrders,
    products = e2eProducts,
    role,
  }: {
    orders?: unknown[];
    products?: unknown[];
    role?: 'accountant' | 'cashier' | 'courier' | 'owner' | 'seller';
  } = {},
) => {
  await page.addInitScript(({ orders, products, role }) => {
    window.localStorage.clear();
    window.localStorage.setItem('@appmayda/admin-products', JSON.stringify(products));
    window.localStorage.setItem('@appmayda/admin-orders', JSON.stringify(orders));
    if (role) {
      window.localStorage.setItem('@appmayda/admin-local-session', JSON.stringify({
        createdAt: '2026-05-29T10:00:00.000Z',
        email: `E2E ${role}`,
        expiresAt: '2099-01-01T00:00:00.000Z',
        mode: 'local',
        role,
        sessionId: `e2e-${role}`,
        storeId: 'main',
      }));
    }
  }, { orders, products, role });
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

type CustomerOrderRpcInput = {
  address_reference?: string | null;
  coupon_code?: string | null;
  created_at?: string;
  customer_address?: string;
  customer_name?: string;
  customer_phone?: string;
  delivery_fee?: number;
  delivery_method?: string;
  delivery_window?: string | null;
  delivery_zone_id?: string;
  discount_amount?: number;
  id?: string;
  items?: Array<{
    product_id?: string;
    quantity?: number;
  }>;
  payment_method?: string;
  payment_operation_number?: string | null;
  payment_proof_image_url?: string | null;
  payment_status?: string;
  payment_timing?: string;
};

const getRequestOrderInput = (postData: string | null): CustomerOrderRpcInput => {
  if (!postData) {
    return {};
  }

  const parsedValue = JSON.parse(postData) as { order_input?: CustomerOrderRpcInput };
  return parsedValue.order_input ?? {};
};

const createCustomerOrderRpcResponse = (orderInput: CustomerOrderRpcInput) => {
  const items = (orderInput.items ?? []).map((item) => {
    const product = e2eProducts.find((candidate) => candidate.id === item.product_id);
    const quantity = Number(item.quantity ?? 0);

    return {
      price: product?.price ?? 0,
      product_id: item.product_id ?? '',
      product_name: product?.name ?? item.product_id ?? 'Producto E2E',
      quantity,
    };
  });
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0);
  const deliveryFee = Number(orderInput.delivery_fee ?? 0);
  const discount = Number(orderInput.discount_amount ?? 0);

  return [
    {
      address_reference: orderInput.address_reference ?? null,
      client_created_at: orderInput.created_at ?? new Date().toISOString(),
      coupon_code: orderInput.coupon_code ?? null,
      created_at: new Date().toISOString(),
      customer_address: orderInput.customer_address ?? '',
      customer_name: orderInput.customer_name ?? 'Cliente E2E',
      customer_phone: orderInput.customer_phone ?? '987654321',
      delivery_fee: deliveryFee,
      delivery_method: orderInput.delivery_method ?? 'delivery',
      delivery_window: orderInput.delivery_window ?? 'Lo antes posible',
      delivery_zone_id: orderInput.delivery_zone_id ?? 'standard',
      discount_amount: discount,
      id: orderInput.id ?? 'MYD-E2E-OFFLINE',
      items,
      payment_method: orderInput.payment_method ?? 'Efectivo',
      payment_operation_number: orderInput.payment_operation_number ?? null,
      payment_proof_image_url: orderInput.payment_proof_image_url ?? null,
      payment_status: orderInput.payment_status ?? 'pending',
      payment_timing: orderInput.payment_timing ?? 'onDelivery',
      status: 'pending',
      subtotal,
      total: Math.max(0, subtotal + deliveryFee - discount),
    },
  ];
};

const parseRequestJson = <Value>(postData: string | null, fallback: Value): Value => {
  if (!postData) {
    return fallback;
  }

  try {
    return JSON.parse(postData) as Value;
  } catch {
    return fallback;
  }
};

export type PaymentProofUploadMockState = {
  alreadyAttachedResponses: number;
  alreadyUploadedResponses: number;
  attachedProofs: Array<{
    orderId: string;
    phone: string;
    remotePath: string;
    submittedAt: string | null;
  }>;
  attachAttempts: number;
  createdOrderIds: string[];
  duplicateAttachAttempts: number;
  duplicateUploadAttempts: number;
  failedAttachAttempts: number;
  failedUploadAttempts: number;
  signedUploadRequests: Array<{
    fileName: string | null;
    idempotencyKey: string | null;
    mimeType: string | null;
    objectPath: string;
    orderId: string;
    phone: string;
  }>;
  uploadContentTypes: string[];
  uploadAttempts: number;
  uploadedObjectPaths: string[];
};

type PaymentProofOrderMockOptions = {
  failAttachAttempts?: number;
  failUploadAttempts?: number;
};

type PaymentProofSignedUploadRequest = {
  fileName?: string | null;
  idempotencyKey?: string | null;
  mimeType?: string | null;
  orderId?: string;
  phone?: string;
};

type AttachCustomerPaymentProofRequest = {
  order_id_input?: string;
  payment_proof_image_url_input?: string;
  payment_proof_submitted_at_input?: string | null;
  phone_input?: string;
};

const getPaymentProofObjectPathFromUrl = (url: string) => {
  const parsedUrl = new URL(url);
  const marker = '/storage/v1/object/payment-proofs/';
  const markerIndex = parsedUrl.pathname.indexOf(marker);

  return markerIndex >= 0
    ? decodeURIComponent(parsedUrl.pathname.slice(markerIndex + marker.length))
    : '';
};

const getSafePaymentProofPathPart = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);

const getPaymentProofExtension = (fileName?: string | null, mimeType?: string | null) => {
  const extension = fileName?.split('.').pop()?.trim().toLowerCase();

  if (extension && ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(extension)) {
    return extension === 'jpeg' ? 'jpg' : extension;
  }

  if (mimeType?.includes('png')) {
    return 'png';
  }

  return 'jpg';
};

const createE2ePaymentProofObjectPath = ({
  fileName,
  idempotencyKey,
  mimeType,
  orderId,
}: {
  fileName?: string | null;
  idempotencyKey?: string | null;
  mimeType?: string | null;
  orderId: string;
}) => {
  const extension = getPaymentProofExtension(fileName, mimeType);
  const safeOrderPath = getSafePaymentProofPathPart(orderId);
  const safeIdempotencyKey = getSafePaymentProofPathPart(idempotencyKey ?? '');
  const objectName = safeIdempotencyKey || 'comprobante-yape';

  return `${safeOrderPath}/${objectName}.${extension}`;
};

export const mockSupabaseForClientPaymentProofOrder = async (
  page: Page,
  { failAttachAttempts = 0, failUploadAttempts = 0 }: PaymentProofOrderMockOptions = {},
) => {
  const state: PaymentProofUploadMockState = {
    alreadyAttachedResponses: 0,
    alreadyUploadedResponses: 0,
    attachedProofs: [],
    attachAttempts: 0,
    createdOrderIds: [],
    duplicateAttachAttempts: 0,
    duplicateUploadAttempts: 0,
    failedAttachAttempts: 0,
    failedUploadAttempts: 0,
    signedUploadRequests: [],
    uploadContentTypes: [],
    uploadAttempts: 0,
    uploadedObjectPaths: [],
  };

  await page.unroute('**/rest/v1/**');
  await page.route('**/functions/v1/create-payment-proof-upload', async (route) => {
    const requestBody = parseRequestJson<PaymentProofSignedUploadRequest>(
      route.request().postData(),
      {},
    );
    const orderId = requestBody.orderId ?? 'MYD-E2E-PROOF';
    const objectPath = createE2ePaymentProofObjectPath({
      fileName: requestBody.fileName,
      idempotencyKey: requestBody.idempotencyKey,
      mimeType: requestBody.mimeType,
      orderId,
    });
    const attachedProof = state.attachedProofs.find(
      (proof) => proof.orderId === orderId && proof.remotePath === objectPath,
    );

    state.signedUploadRequests.push({
      fileName: requestBody.fileName ?? null,
      idempotencyKey: requestBody.idempotencyKey ?? null,
      mimeType: requestBody.mimeType ?? null,
      objectPath,
      orderId,
      phone: requestBody.phone ?? '',
    });

    if (attachedProof) {
      state.alreadyAttachedResponses += 1;
      await route.fulfill({
        body: JSON.stringify({
          alreadyAttached: true,
          bucket: 'payment-proofs',
          contentType: requestBody.mimeType ?? 'image/png',
          expiresInSeconds: 0,
          idempotencyKey: requestBody.idempotencyKey ?? null,
          objectPath,
          path: `payment-proofs/${objectPath}`,
        }),
        contentType: 'application/json',
        status: 200,
      });
      return;
    }

    if (state.uploadedObjectPaths.includes(objectPath)) {
      state.alreadyUploadedResponses += 1;
      await route.fulfill({
        body: JSON.stringify({
          alreadyUploaded: true,
          bucket: 'payment-proofs',
          contentType: requestBody.mimeType ?? 'image/png',
          expiresInSeconds: 0,
          idempotencyKey: requestBody.idempotencyKey ?? null,
          objectPath,
          path: `payment-proofs/${objectPath}`,
        }),
        contentType: 'application/json',
        status: 200,
      });
      return;
    }

    await route.fulfill({
      body: JSON.stringify({
        bucket: 'payment-proofs',
        contentType: requestBody.mimeType ?? 'image/png',
        expiresInSeconds: 300,
        idempotencyKey: requestBody.idempotencyKey ?? null,
        objectPath,
        path: `payment-proofs/${objectPath}`,
        signedUrl: `/storage/v1/object/payment-proofs/${objectPath}?token=e2e-signed-upload`,
        token: 'e2e-signed-upload',
      }),
      contentType: 'application/json',
      status: 200,
    });
  });
  await page.route('**/storage/v1/object/payment-proofs/**', async (route) => {
    if (route.request().method() === 'PUT') {
      state.uploadAttempts += 1;

      if (state.uploadAttempts <= failUploadAttempts) {
        state.failedUploadAttempts += 1;
        await route.fulfill({
          body: JSON.stringify({ message: 'E2E signed upload unavailable.' }),
          contentType: 'application/json',
          status: 503,
        });
        return;
      }

      const objectPath = getPaymentProofObjectPathFromUrl(route.request().url());

      if (state.uploadedObjectPaths.includes(objectPath)) {
        state.duplicateUploadAttempts += 1;
        await route.fulfill({
          body: JSON.stringify({ message: 'The resource already exists.' }),
          contentType: 'application/json',
          status: 409,
        });
        return;
      }

      state.uploadedObjectPaths.push(objectPath);
      state.uploadContentTypes.push(route.request().headers()['content-type'] ?? '');
      await route.fulfill({
        body: JSON.stringify({ ok: true }),
        contentType: 'application/json',
        status: 200,
      });
      return;
    }

    await route.fulfill({
      body: Buffer.from(e2ePaymentProofImageBase64, 'base64'),
      contentType: 'image/png',
      status: 200,
    });
  });
  await page.route('**/rest/v1/**', async (route) => {
    const url = route.request().url();

    if (url.includes('/rpc/get_customer_order_status')) {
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

    if (url.includes('/rpc/create_customer_order')) {
      const orderInput = getRequestOrderInput(route.request().postData());
      state.createdOrderIds.push(orderInput.id ?? '');
      await route.fulfill({
        body: JSON.stringify(createCustomerOrderRpcResponse(orderInput)),
        contentType: 'application/json',
        status: 200,
      });
      return;
    }

    if (url.includes('/rpc/attach_customer_payment_proof')) {
      state.attachAttempts += 1;

      if (state.attachAttempts <= failAttachAttempts) {
        state.failedAttachAttempts += 1;
        await route.fulfill({
          body: JSON.stringify({ message: 'E2E attach payment proof unavailable.' }),
          contentType: 'application/json',
          status: 503,
        });
        return;
      }

      const requestBody = parseRequestJson<AttachCustomerPaymentProofRequest>(
        route.request().postData(),
        {},
      );
      const attachedProof = {
        orderId: requestBody.order_id_input ?? '',
        phone: requestBody.phone_input ?? '',
        remotePath: requestBody.payment_proof_image_url_input ?? '',
        submittedAt: requestBody.payment_proof_submitted_at_input ?? null,
      };
      const alreadyAttached = state.attachedProofs.some(
        (proof) => proof.orderId === attachedProof.orderId && proof.remotePath === attachedProof.remotePath,
      );

      if (alreadyAttached) {
        state.duplicateAttachAttempts += 1;
      } else {
        state.attachedProofs.push(attachedProof);
      }

      await route.fulfill({
        body: JSON.stringify([
          {
            id: attachedProof.orderId,
            payment_proof_image_url: attachedProof.remotePath,
            payment_proof_submitted_at: attachedProof.submittedAt,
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

  return state;
};

export const mockSupabaseForClientOrderSync = async (
  page: Page,
  {
    canCreateOrder,
    onCreateOrderSynced,
  }: {
    canCreateOrder: () => boolean;
    onCreateOrderSynced: (orderId: string) => void;
  },
) => {
  await page.unroute('**/rest/v1/**');
  await page.route('**/rest/v1/**', async (route) => {
    const url = route.request().url();

    if (url.includes('/rpc/get_customer_order_status')) {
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

    if (url.includes('/rpc/create_customer_order')) {
      if (!canCreateOrder()) {
        await route.fulfill({
          body: JSON.stringify({ message: 'E2E offline queue keeps the order local.' }),
          contentType: 'application/json',
          status: 503,
        });
        return;
      }

      const orderInput = getRequestOrderInput(route.request().postData());
      onCreateOrderSynced(orderInput.id ?? '');
      await route.fulfill({
        body: JSON.stringify(createCustomerOrderRpcResponse(orderInput)),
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
