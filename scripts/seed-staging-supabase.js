const fs = require('fs');
const path = require('path');
const {
  getEnvValue,
  loadProjectEnv,
  printValidationResult,
  validateStagingSeedEnv,
} = require('./env-validation');

const rootDir = path.resolve(__dirname, '..');
const { env } = loadProjectEnv(rootDir);
const getEnv = (key) => getEnvValue(env, key);
const supabaseUrl = getEnv('EXPO_PUBLIC_SUPABASE_URL').replace(/\/$/, '');
const anonKey = getEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY');
const serviceRoleKey = getEnv('SUPABASE_STAGING_SERVICE_ROLE_KEY');
const adminEmail = getEnv('SUPABASE_STAGING_ADMIN_EMAIL').toLowerCase();
const adminPassword = getEnv('SUPABASE_STAGING_ADMIN_PASSWORD');

const validation = validateStagingSeedEnv(env);

if (!printValidationResult({
  failureTitle: 'Staging seed failed before network calls:',
  result: validation,
})) {
  process.exit(1);
}

const serviceHeaders = {
  apikey: serviceRoleKey,
  Authorization: `Bearer ${serviceRoleKey}`,
  'Content-Type': 'application/json',
};

const anonHeaders = {
  apikey: anonKey,
  'Content-Type': 'application/json',
};

const readResponse = async (response) => {
  const text = await response.text();

  if (!text) {
    return undefined;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const assertOk = async (response, label) => {
  const payload = await readResponse(response);

  if (!response.ok) {
    const detail = typeof payload === 'string' ? payload : JSON.stringify(payload);
    throw new Error(`${label} failed (${response.status}): ${detail}`);
  }

  return payload;
};

const restFetch = async (pathValue, { body, headers = {}, method = 'GET' } = {}) => {
  const response = await fetch(`${supabaseUrl}/rest/v1/${pathValue}`, {
    method,
    headers: {
      ...serviceHeaders,
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return assertOk(response, `${method} /rest/v1/${pathValue}`);
};

const authFetch = async (pathValue, { body, method = 'GET' } = {}) => {
  const response = await fetch(`${supabaseUrl}/auth/v1/${pathValue}`, {
    method,
    headers: serviceHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return { payload: await readResponse(response), response };
};

const signInAdmin = async () => {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: anonHeaders,
    body: JSON.stringify({
      email: adminEmail,
      password: adminPassword,
    }),
  });

  return assertOk(response, 'staging admin sign-in');
};

const seedStores = [
  {
    address: 'Av. Staging 100',
    id: 'main',
    name: 'Mayda Staging Principal',
    status: 'active',
  },
  {
    address: 'Sucursal aislada para pruebas multi-store',
    id: 'staging-norte',
    name: 'Mayda Staging Norte',
    status: 'active',
  },
];

const seedCategories = [
  { accent: '#f59e0b', id: 'groceries', name: 'Abarrotes' },
  { accent: '#0ea5e9', id: 'drinks', name: 'Bebidas' },
  { accent: '#10b981', id: 'cleaning', name: 'Limpieza' },
  { accent: '#ef4444', id: 'snacks', name: 'Snacks' },
];

const seedProducts = [
  {
    active: true,
    category_id: 'groceries',
    cost: 13.2,
    description: 'Bolsa familiar de arroz seleccionado para pruebas staging.',
    id: 'p-001',
    image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=900&q=80',
    min_stock: 8,
    name: 'Arroz extra 5 kg',
    old_price: 21.9,
    price: 18.9,
    rating: 4.8,
    sold_count: 86,
    stock: 24,
    store_id: 'main',
    tag: 'Staging',
    unit: 'bolsa',
  },
  {
    active: true,
    category_id: 'groceries',
    cost: 5.9,
    description: 'Aceite para cocina diaria, botella sellada de un litro.',
    id: 'p-002',
    image_url: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=900&q=80',
    min_stock: 8,
    name: 'Aceite vegetal 1 L',
    old_price: null,
    price: 8.5,
    rating: 4.7,
    sold_count: 52,
    stock: 21,
    store_id: 'main',
    tag: null,
    unit: 'botella',
  },
  {
    active: true,
    category_id: 'drinks',
    cost: 7.4,
    description: 'Botella de 3 litros para validar checkout y stock.',
    id: 'p-003',
    image_url: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=900&q=80',
    min_stock: 6,
    name: 'Gaseosa familiar',
    old_price: 12.5,
    price: 11,
    rating: 4.6,
    sold_count: 39,
    stock: 18,
    store_id: 'main',
    tag: 'Oferta',
    unit: 'botella',
  },
  {
    active: true,
    category_id: 'snacks',
    cost: 3.6,
    description: 'Paquete familiar para pruebas de catalogo.',
    id: 'p-007',
    image_url: 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=900&q=80',
    min_stock: 10,
    name: 'Galletas surtidas',
    old_price: null,
    price: 5.9,
    rating: 4.9,
    sold_count: 63,
    stock: 26,
    store_id: 'main',
    tag: 'Nuevo',
    unit: 'paquete',
  },
];

const seedPromotion = {
  banner_text: 'Ambiente staging conectado a Supabase real.',
  banner_title: 'Staging listo para probar',
  combos: [],
  coupon: {
    active: true,
    code: 'STAGING5',
    discountAmount: 5,
    minAmount: 45,
  },
  featured_product_ids: ['p-001', 'p-002', 'p-003'],
  id: 'main',
  inactive_customer_promotion: { active: true, minDaysInactive: 21 },
  offer_product_ids: ['p-003', 'p-007'],
  offer_schedule: { active: true, endDate: '', label: 'Seed staging', startDate: '' },
  weekly_campaigns: [],
  whatsapp_templates: {
    alto_valor: 'Hola {nombre}, staging alto valor de {negocio}{cuponTexto}.',
    frecuente: 'Hola {nombre}, staging frecuente con {producto}{cuponTexto}.',
    inactivo: 'Hola {nombre}, staging recuperacion de {negocio}{cuponTexto}.',
    nuevo: 'Hola {nombre}, staging bienvenida de {negocio}{cuponTexto}.',
  },
};

const seedCustomerProfiles = [
  {
    display_name: 'Cliente Staging',
    last_contacted_at: new Date().toISOString(),
    note: 'Cliente semilla para drill de recuperacion.',
    phone: '999888777',
    store_id: 'main',
    updated_at: new Date().toISOString(),
  },
];

const seedOrders = [
  {
    address_reference: 'Puerta azul',
    client_created_at: '2026-05-20T10:00:00.000Z',
    courier_email: null,
    created_at: '2026-05-20T10:00:00.000Z',
    customer_address: 'Av. Staging 100',
    customer_name: 'Cliente Staging',
    customer_phone: '999888777',
    delivery_fee: 0,
    delivery_method: 'pickup',
    delivery_window: '10:00 - 12:00',
    delivery_zone_id: 'standard',
    discount_amount: 0,
    estimated_delivery_at: null,
    id: 'MYD-STAGING-SEED-ORDER',
    internal_note: 'Pedido semilla para backup recovery drill.',
    note: 'Pedido semilla staging',
    payment_method: 'Yape',
    payment_operation_number: 'STAGING-001',
    payment_proof_image_url: 'payment-proofs/staging-seed-proof.png',
    payment_proof_submitted_at: '2026-05-20T10:05:00.000Z',
    payment_status: 'verified',
    payment_timing: 'now',
    status: 'delivered',
    store_id: 'main',
    subtotal: 18.9,
    total: 18.9,
    updated_at: '2026-05-20T10:10:00.000Z',
  },
];

const seedOrderItems = [
  {
    order_id: 'MYD-STAGING-SEED-ORDER',
    price: 18.9,
    product_id: 'p-001',
    product_name: 'Arroz extra 5 kg',
    quantity: 1,
  },
];

const seedCashClosures = [
  {
    business_date: '2026-05-20',
    closed_at: '2026-05-20T23:00:00.000Z',
    closed_by: adminEmail,
    counted_total: 18.9,
    difference: 0,
    difference_reason: '',
    expected_total: 18.9,
    id: 'cash-staging-2026-05-20',
    notes: 'Cierre semilla para drill de recuperacion.',
    opened_at: '2026-05-20T09:00:00.000Z',
    opened_by: adminEmail,
    payments: [{ countedTotal: 18.9, difference: 0, expectedTotal: 18.9, method: 'Yape' }],
    shift_id: null,
    snapshot: {
      generatedAt: '2026-05-20T23:00:00.000Z',
      orders: [],
      summary: {
        billableOrders: 1,
        byPayment: [{ count: 1, method: 'Yape', total: 18.9 }],
        cancelledOrders: 0,
        paidOrders: 1,
        paidTotal: 18.9,
        pendingCashOrders: 0,
        pendingCashTotal: 0,
        totalOrders: 1,
        totalSales: 18.9,
      },
    },
    store_id: 'main',
  },
];

const seedStockMovements = [
  {
    created_at: '2026-05-20T10:10:00.000Z',
    id: '00000000-0000-4000-8000-000000000101',
    movement_type: 'sale',
    next_stock: 23,
    previous_stock: 24,
    product_id: 'p-001',
    product_name: 'Arroz extra 5 kg',
    quantity: -1,
    reason: 'Pedido semilla staging',
    store_id: 'main',
  },
];

const seedAuditEvents = [
  {
    action: 'staging_seed_backup_drill',
    actor_email: adminEmail,
    created_at: '2026-05-20T10:10:00.000Z',
    detail: 'Datos semilla para recovery drill.',
    device_id: 'staging-seed',
    entity_id: 'MYD-STAGING-SEED-ORDER',
    entity_type: 'order',
    id: '00000000-0000-4000-8000-000000000201',
    metadata: { source: 'seed-staging-supabase' },
    risk_level: 'normal',
    session_id: null,
    store_id: 'main',
  },
];

const upsertRows = async (tableName, rows, conflictColumn) => {
  await restFetch(`${tableName}?on_conflict=${conflictColumn}`, {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: rows,
  });
};

const deleteRows = async (tableName, query) => {
  await restFetch(`${tableName}?${query}`, {
    method: 'DELETE',
    headers: {
      Prefer: 'return=minimal',
    },
  });
};

const ensureAuthUser = async () => {
  const { payload, response } = await authFetch('admin/users', {
    method: 'POST',
    body: {
      email: adminEmail,
      email_confirm: true,
      password: adminPassword,
      user_metadata: {
        environment: 'staging',
        source: 'appmayda-seed',
      },
    },
  });

  if (response.ok) {
    console.log(`[ok] Auth user ready: ${adminEmail}`);
    return;
  }

  const detail = typeof payload === 'string' ? payload : JSON.stringify(payload);

  if (/already|exist|registered/i.test(detail)) {
    console.log(`[ok] Auth user already exists: ${adminEmail}`);
    return;
  }

  throw new Error(`Could not create staging auth user (${response.status}): ${detail}`);
};

const writeManifest = (summary) => {
  const manifestPath = path.join(rootDir, 'docs', 'staging-seed-manifest.json');
  const manifest = {
    generatedAt: new Date().toISOString(),
    ...summary,
  };

  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
};

const main = async () => {
  await ensureAuthUser();
  await upsertRows('stores', seedStores, 'id');
  console.log(`[ok] Seeded ${seedStores.length} stores.`);

  await upsertRows('categories', seedCategories, 'id');
  console.log(`[ok] Seeded ${seedCategories.length} categories.`);

  await upsertRows('products', seedProducts, 'id');
  console.log(`[ok] Seeded ${seedProducts.length} products.`);

  await upsertRows('promotion_settings', [seedPromotion], 'id');
  console.log('[ok] Seeded promotion settings.');

  await upsertRows('customer_profiles', seedCustomerProfiles, 'phone');
  console.log(`[ok] Seeded ${seedCustomerProfiles.length} customer profile(s).`);

  await upsertRows('orders', seedOrders, 'id');
  await deleteRows('order_items', 'order_id=eq.MYD-STAGING-SEED-ORDER');
  await restFetch('order_items', {
    method: 'POST',
    headers: {
      Prefer: 'return=minimal',
    },
    body: seedOrderItems,
  });
  console.log(`[ok] Seeded ${seedOrders.length} order(s).`);

  await upsertRows('cash_closures', seedCashClosures, 'id');
  console.log(`[ok] Seeded ${seedCashClosures.length} cash closure(s).`);

  await upsertRows('stock_movements', seedStockMovements, 'id');
  console.log(`[ok] Seeded ${seedStockMovements.length} stock movement(s).`);

  await upsertRows('audit_events', seedAuditEvents, 'id');
  console.log(`[ok] Seeded ${seedAuditEvents.length} audit event(s).`);

  await upsertRows('admin_users', [
    {
      created_at: new Date().toISOString(),
      email: adminEmail,
      role: 'owner',
      store_id: 'main',
    },
  ], 'email');
  console.log(`[ok] Authorized admin owner in public.admin_users: ${adminEmail}`);

  const session = await signInAdmin();

  if (!session?.access_token) {
    throw new Error('Staging admin sign-in did not return access_token after seed.');
  }

  writeManifest({
    adminEmail,
    backupDrillOrderIds: seedOrders.map((order) => order.id),
    cashClosureIds: seedCashClosures.map((closure) => closure.id),
    productIds: seedProducts.map((product) => product.id),
    storeIds: seedStores.map((store) => store.id),
  });
  console.log('[ok] Staging admin auth verified.');
  console.log('Staging seed passed. Run npm run staging:supabase next.');
};

main().catch((error) => {
  console.error('Staging seed failed:');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
