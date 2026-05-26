const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const envPath = path.join(rootDir, '.env');

const parseEnvFile = (filePath) => {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .reduce((values, rawLine) => {
      const line = rawLine.trim();

      if (!line || line.startsWith('#')) {
        return values;
      }

      const separatorIndex = line.indexOf('=');

      if (separatorIndex === -1) {
        return values;
      }

      const key = line.slice(0, separatorIndex).trim();
      const value = line.slice(separatorIndex + 1).trim().replace(/^['"]|['"]$/g, '');

      if (key) {
        values[key] = value;
      }

      return values;
    }, {});
};

const env = { ...parseEnvFile(envPath), ...process.env };
const getEnv = (key) => String(env[key] ?? '').trim();
const supabaseUrl = getEnv('EXPO_PUBLIC_SUPABASE_URL').replace(/\/$/, '');
const anonKey = getEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY');
const adminEmail = getEnv('SUPABASE_STAGING_ADMIN_EMAIL');
const adminPassword = getEnv('SUPABASE_STAGING_ADMIN_PASSWORD');
const stagingConfirm = getEnv('SUPABASE_STAGING_CONFIRM');
const shouldRunRetention = getEnv('SUPABASE_STAGING_RUN_RETENTION').toLowerCase() === 'true';
const stagingAlertWebhookUrl = getEnv('SUPABASE_STAGING_ALERT_WEBHOOK_URL') || getEnv('APPMAYDA_ALERT_WEBHOOK_URL');
const stagingClientId = `staging-${Date.now().toString(36)}`;

const failures = [];

const requireEnv = (key, detail) => {
  if (!getEnv(key)) {
    failures.push(`${key}: ${detail}`);
  }
};

const notifyStagingFailure = async (error) => {
  if (!stagingAlertWebhookUrl || typeof fetch !== 'function') {
    return;
  }

  const message = error instanceof Error ? error.message : String(error);

  try {
    await fetch(stagingAlertWebhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        detail: message,
        severity: 'high',
        source: 'appmayda-staging',
        title: 'Supabase staging check failed',
      }),
    });
  } catch {
    // Alerting should not hide the original staging failure.
  }
};

requireEnv('EXPO_PUBLIC_SUPABASE_URL', 'apunta a tu proyecto Supabase staging.');
requireEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY', 'usa la anon key publica de staging.');
requireEnv('SUPABASE_STAGING_ADMIN_EMAIL', 'correo admin owner autorizado en public.admin_users.');
requireEnv('SUPABASE_STAGING_ADMIN_PASSWORD', 'password del usuario admin de staging.');

if (stagingConfirm !== 'I_AM_USING_STAGING') {
  failures.push('SUPABASE_STAGING_CONFIRM: define I_AM_USING_STAGING para confirmar que no estas apuntando a produccion.');
}

if (supabaseUrl && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
  failures.push('EXPO_PUBLIC_SUPABASE_URL: usa una URL HTTPS valida de Supabase staging.');
}

if (/tu-proyecto|example|placeholder|demo/i.test(supabaseUrl) || /tu_anon_key|example|placeholder|demo/i.test(anonKey)) {
  failures.push('Staging usa valores de ejemplo. Completa credenciales reales.');
}

if (failures.length > 0) {
  console.error('Supabase staging check failed before network calls:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

const baseHeaders = (token = anonKey) => ({
  apikey: anonKey,
  Authorization: `Bearer ${token}`,
  'X-AppMayda-Client-Id': stagingClientId,
});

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

const restFetch = async (pathValue, { body, headers = {}, method = 'GET', token = anonKey } = {}) => {
  const response = await fetch(`${supabaseUrl}/rest/v1/${pathValue}`, {
    method,
    headers: {
      ...baseHeaders(token),
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return assertOk(response, `${method} /rest/v1/${pathValue}`);
};

const rawRestFetch = async (pathValue, { body, headers = {}, method = 'GET', token = anonKey } = {}) =>
  fetch(`${supabaseUrl}/rest/v1/${pathValue}`, {
    method,
    headers: {
      ...baseHeaders(token),
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const rawStorageFetch = async (objectPath, { body, contentType, method = 'POST', token = anonKey } = {}) =>
  fetch(`${supabaseUrl}/storage/v1/object/payment-proofs/${objectPath}`, {
    method,
    headers: {
      ...baseHeaders(token),
      'Content-Type': contentType,
      'x-upsert': 'false',
    },
    body,
  });

const functionsFetch = async (functionName, { body, headers = {}, method = 'POST', token = anonKey } = {}) => {
  const response = await fetch(`${supabaseUrl}/functions/v1/${functionName}`, {
    method,
    headers: {
      ...baseHeaders(token),
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return assertOk(response, `${method} /functions/v1/${functionName}`);
};

const uploadToSignedUrl = async (signedUrl, { body, contentType }) => {
  const response = await fetch(signedUrl.startsWith('/') ? `${supabaseUrl}${signedUrl}` : signedUrl, {
    method: 'PUT',
    headers: {
      apikey: anonKey,
      'cache-control': 'max-age=3600',
      'Content-Type': contentType,
      'x-upsert': 'false',
    },
    body,
  });

  return assertOk(response, 'PUT signed payment proof upload URL');
};

const signInAdmin = async () => {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: adminEmail,
      password: adminPassword,
    }),
  });
  const payload = await assertOk(response, 'admin auth');

  if (!payload?.access_token) {
    throw new Error('admin auth did not return access_token.');
  }

  return payload.access_token;
};

const getFirstStockedProduct = async () => {
  const products = await restFetch('catalog_products?select=id,name,stock,price&active=eq.true&stock=gt.0&order=name.asc&limit=1');
  const product = Array.isArray(products) ? products[0] : undefined;

  if (!product) {
    throw new Error('Staging catalog needs at least one active product with stock > 0.');
  }

  return product;
};

const getAdminProduct = async (productId, adminToken) => {
  const rows = await restFetch(
    `products?id=eq.${encodeURIComponent(productId)}&select=id,name,stock,sold_count&limit=1`,
    { token: adminToken },
  );
  const product = Array.isArray(rows) ? rows[0] : undefined;

  if (!product) {
    throw new Error(`Admin could not read product ${productId}. Check admin role and RLS.`);
  }

  return product;
};

const normalizeStock = (value) => Number(value ?? 0);
const safeOrderPath = (orderId) => orderId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
const clientActionId = (action, entityId) =>
  `${action}-${entityId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48)}-${Date.now().toString(36)}`;

const pngBytes = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lwz4VwAAAABJRU5ErkJggg==',
  'base64',
);
const stagingContext = {
  adminToken: '',
  orderId: '',
};

const getLocalMigrationFiles = () =>
  fs
    .readdirSync(path.join(rootDir, 'database', 'migrations'))
    .filter((fileName) => /^\d{3}_.+\.sql$/.test(fileName))
    .sort();

const verifySchemaMigrations = async (adminToken) => {
  const localMigrations = getLocalMigrationFiles();
  const expectedVersions = localMigrations.map((fileName) => fileName.slice(0, 3));
  const appliedRows = await restFetch('schema_migrations?select=version,name&order=version.asc', {
    token: adminToken,
  });
  const appliedVersions = new Set((Array.isArray(appliedRows) ? appliedRows : []).map((row) => row.version));
  const missingVersions = expectedVersions.filter((version) => !appliedVersions.has(version));

  if (missingVersions.length > 0) {
    throw new Error(`schema_migrations missing versions: ${missingVersions.join(', ')}.`);
  }

  console.log(`✓ schema_migrations matches ${expectedVersions.length} local migrations.`);
};

const cleanupStagingOrder = async () => {
  if (!stagingContext.adminToken || !stagingContext.orderId) {
    return;
  }

  await restFetch('rpc/cancel_order', {
    method: 'POST',
    token: stagingContext.adminToken,
    body: {
      client_action_id_input: clientActionId('staging-cleanup-cancel', stagingContext.orderId),
      order_id_input: stagingContext.orderId,
    },
  });
};

const main = async () => {
  const adminToken = await signInAdmin();
  stagingContext.adminToken = adminToken;
  console.log('✓ Admin auth works in staging.');

  await verifySchemaMigrations(adminToken);

  const publicProduct = await getFirstStockedProduct();
  const productBefore = await getAdminProduct(publicProduct.id, adminToken);
  const stockBefore = normalizeStock(productBefore.stock);

  if (stockBefore <= 0) {
    throw new Error(`Product ${publicProduct.id} has no stock in admin view.`);
  }

  const shortId = crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase();
  const orderId = `MYD-STG-${shortId}`;
  const customerPhone = `519${String(Date.now()).slice(-8)}`;
  stagingContext.orderId = orderId;

  const createdRows = await restFetch('rpc/create_customer_order', {
    method: 'POST',
    body: {
      order_input: {
        coupon_code: null,
        created_at: new Date().toISOString(),
        customer_address: 'Staging smoke test',
        customer_name: 'Cliente Staging',
        customer_phone: customerPhone,
        delivery_fee: 0,
        delivery_method: 'pickup',
        delivery_window: 'Lo antes posible',
        delivery_zone_id: 'pickup',
        discount_amount: 0,
        id: orderId,
        items: [{ product_id: publicProduct.id, quantity: 1 }],
        note: 'Pedido automatico de staging',
        payment_method: 'Yape',
        payment_operation_number: null,
        payment_proof_image_url: null,
        payment_proof_submitted_at: null,
        payment_status: 'pending',
        payment_timing: 'now',
      },
    },
  });
  const createdOrder = Array.isArray(createdRows) ? createdRows[0] : undefined;

  if (createdOrder?.id !== orderId) {
    throw new Error('create_customer_order returned an unexpected order.');
  }

  const productAfterCreate = await getAdminProduct(publicProduct.id, adminToken);

  if (normalizeStock(productAfterCreate.stock) !== stockBefore - 1) {
    throw new Error('Stock was not decremented by create_customer_order.');
  }

  console.log(`✓ Customer order ${orderId} created and stock decremented.`);

  const forbiddenUpload = await rawStorageFetch(`${safeOrderPath(orderId)}/${Date.now().toString(36)}-blocked-proof.png`, {
    body: pngBytes,
    contentType: 'image/png',
  });

  if (forbiddenUpload.ok) {
    throw new Error('Anonymous direct storage upload unexpectedly succeeded. Use the Edge Function signed upload flow.');
  }

  console.log('✓ Anonymous direct payment-proof storage upload is blocked.');

  const signedUpload = await functionsFetch('create-payment-proof-upload', {
    body: {
      fileName: 'staging-proof.png',
      mimeType: 'image/png',
      orderId,
      phone: customerPhone,
    },
  });
  const objectPath = signedUpload.objectPath;

  if (!objectPath || !signedUpload.signedUrl) {
    throw new Error('create-payment-proof-upload did not return objectPath and signedUrl.');
  }

  await uploadToSignedUrl(signedUpload.signedUrl, {
    body: pngBytes,
    contentType: 'image/png',
  });
  console.log('✓ Edge Function returns a validated signed proof upload URL.');

  const forbiddenPatch = await rawRestFetch(`orders?id=eq.${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: {
      payment_proof_image_url: objectPath,
    },
  });

  if (forbiddenPatch.ok) {
    throw new Error('Anonymous direct orders PATCH unexpectedly succeeded. RLS is too permissive.');
  }

  console.log('✓ Anonymous direct orders PATCH is blocked by RLS.');

  await restFetch('rpc/attach_customer_payment_proof', {
    method: 'POST',
    body: {
      order_id_input: orderId,
      payment_proof_image_url_input: objectPath,
      payment_proof_submitted_at_input: new Date().toISOString(),
      phone_input: customerPhone,
    },
  });

  const [orderWithProof] = await restFetch('rpc/get_customer_order_status', {
    method: 'POST',
    body: {
      order_id_input: orderId,
      phone_input: customerPhone,
    },
  });

  if (orderWithProof?.payment_proof_image_url !== objectPath) {
    throw new Error('attach_customer_payment_proof did not link the uploaded object path.');
  }

  console.log('✓ Queued-proof RPC links the proof by order ID + phone.');

  await restFetch('rpc/change_order_status', {
    method: 'POST',
    token: adminToken,
    body: {
      client_action_id_input: clientActionId('staging-confirm', orderId),
      order_id_input: orderId,
      status_input: 'confirmed',
    },
  });
  await restFetch('rpc/cancel_order', {
    method: 'POST',
    token: adminToken,
    body: {
      client_action_id_input: clientActionId('staging-cancel', orderId),
      order_id_input: orderId,
    },
  });

  const [cancelledOrder] = await restFetch('rpc/get_customer_order_status', {
    method: 'POST',
    body: {
      order_id_input: orderId,
      phone_input: customerPhone,
    },
  });

  if (cancelledOrder?.status !== 'cancelled') {
    throw new Error('Admin status RPCs did not cancel the staging order.');
  }

  const productAfterCancel = await getAdminProduct(publicProduct.id, adminToken);

  if (normalizeStock(productAfterCancel.stock) !== stockBefore) {
    throw new Error('Stock was not restored after cancelling the staging order.');
  }

  console.log('✓ Admin RPCs cancel the order and restore stock.');

  if (shouldRunRetention) {
    const cleanupResult = await restFetch('rpc/run_privacy_retention_cleanup', {
      method: 'POST',
      token: adminToken,
      body: { retention_input: {} },
    });

    if (!Object.prototype.hasOwnProperty.call(cleanupResult ?? {}, 'storage_orphan_proofs_deleted')) {
      throw new Error('Retention cleanup did not return storage_orphan_proofs_deleted.');
    }

    console.log('✓ Retention cleanup exposes orphan proof deletion metrics.');
  }

  console.log('Supabase staging check passed.');
};

main().catch(async (error) => {
  await cleanupStagingOrder().catch(() => undefined);
  await notifyStagingFailure(error);
  console.error('Supabase staging check failed:');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
