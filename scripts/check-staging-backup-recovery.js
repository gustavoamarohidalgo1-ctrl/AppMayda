const fs = require('fs');
const path = require('path');
const {
  getEnvValue,
  loadProjectEnv,
  printValidationResult,
  validateStagingBackupRecoveryEnv,
} = require('./env-validation');

const rootDir = path.resolve(__dirname, '..');
const { env } = loadProjectEnv(rootDir);
const getEnv = (key) => getEnvValue(env, key);
const supabaseUrl = getEnv('EXPO_PUBLIC_SUPABASE_URL').replace(/\/$/, '');
const serviceRoleKey = getEnv('SUPABASE_STAGING_SERVICE_ROLE_KEY');

const validation = validateStagingBackupRecoveryEnv(env);

if (!printValidationResult({
  failureTitle: 'Staging backup recovery drill failed before network calls:',
  result: validation,
})) {
  process.exit(1);
}

const serviceHeaders = {
  apikey: serviceRoleKey,
  Authorization: `Bearer ${serviceRoleKey}`,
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

const restFetch = async (pathValue) => {
  const response = await fetch(`${supabaseUrl}/rest/v1/${pathValue}`, {
    headers: serviceHeaders,
  });
  const payload = await readResponse(response);

  if (!response.ok) {
    const detail = typeof payload === 'string' ? payload : JSON.stringify(payload);
    throw new Error(`GET /rest/v1/${pathValue} failed (${response.status}): ${detail}`);
  }

  return Array.isArray(payload) ? payload : [];
};

const numberValue = (value) => {
  const parsedValue = Number(value);

  return Number.isFinite(parsedValue) ? parsedValue : 0;
};

const toProduct = (row) => ({
  active: Boolean(row.active),
  categoryId: row.category_id ?? '',
  cost: row.cost === null || row.cost === undefined ? undefined : numberValue(row.cost),
  description: row.description ?? '',
  id: row.id ?? '',
  imageUrl: row.image_url ?? '',
  minStock: row.min_stock === null || row.min_stock === undefined ? undefined : numberValue(row.min_stock),
  name: row.name ?? '',
  oldPrice: row.old_price === null || row.old_price === undefined ? undefined : numberValue(row.old_price),
  price: numberValue(row.price),
  rating: row.rating === null || row.rating === undefined ? undefined : numberValue(row.rating),
  soldCount: row.sold_count === null || row.sold_count === undefined ? undefined : numberValue(row.sold_count),
  stock: numberValue(row.stock),
  storeId: row.store_id ?? 'main',
  tag: row.tag ?? undefined,
  unit: row.unit ?? 'unidad',
});

const toOrder = (row) => ({
  addressReference: row.address_reference ?? undefined,
  courierEmail: row.courier_email ?? undefined,
  createdAt: row.client_created_at ?? row.created_at,
  customerAddress: row.customer_address ?? '',
  customerName: row.customer_name ?? '',
  customerPhone: row.customer_phone ?? '',
  deliveryFee: numberValue(row.delivery_fee),
  deliveryMethod: row.delivery_method ?? 'delivery',
  deliveryZoneId: row.delivery_zone_id ?? undefined,
  deliveryWindow: row.delivery_window ?? undefined,
  discount: numberValue(row.discount_amount),
  estimatedDeliveryAt: row.estimated_delivery_at ?? undefined,
  id: row.id ?? '',
  internalNote: row.internal_note ?? undefined,
  items: Array.isArray(row.order_items)
    ? row.order_items.map((item) => ({
        price: numberValue(item.price),
        productId: item.product_id ?? '',
        productName: item.product_name ?? '',
        quantity: numberValue(item.quantity),
      }))
    : [],
  paymentMethod: row.payment_method ?? 'Efectivo',
  paymentOperationNumber: row.payment_operation_number ?? undefined,
  paymentProofImageUrl: row.payment_proof_image_url ?? undefined,
  paymentProofSubmittedAt: row.payment_proof_submitted_at ?? undefined,
  paymentStatus: row.payment_status ?? 'pending',
  paymentTiming: row.payment_timing ?? undefined,
  status: row.status ?? 'pending',
  storeId: row.store_id ?? 'main',
  subtotal: numberValue(row.subtotal),
  total: numberValue(row.total),
});

const toCashClosure = (row) => ({
  businessDate: row.business_date ?? '',
  closedAt: row.closed_at ?? row.created_at ?? '',
  closedBy: row.closed_by ?? undefined,
  countedTotal: numberValue(row.counted_total),
  difference: numberValue(row.difference),
  differenceReason: row.difference_reason ?? undefined,
  expectedTotal: numberValue(row.expected_total),
  id: row.id ?? '',
  notes: row.notes ?? '',
  openedAt: row.opened_at ?? undefined,
  openedBy: row.opened_by ?? undefined,
  payments: Array.isArray(row.payments) ? row.payments : [],
  shiftId: row.shift_id ?? undefined,
  snapshot: row.snapshot ?? undefined,
  storeId: row.store_id ?? 'main',
});

const toStockMovement = (row) => ({
  createdAt: row.created_at ?? '',
  id: row.id ?? '',
  nextStock: numberValue(row.next_stock),
  previousStock: numberValue(row.previous_stock),
  productId: row.product_id ?? '',
  productName: row.product_name ?? '',
  quantity: numberValue(row.quantity),
  reason: row.reason ?? '',
  storeId: row.store_id ?? 'main',
  type: row.movement_type ?? 'adjustment',
});

const toAuditEvent = (row) => ({
  action: row.action ?? '',
  actorEmail: row.actor_email ?? '',
  createdAt: row.created_at ?? '',
  deviceId: row.device_id ?? '',
  detail: row.detail ?? '',
  entityId: row.entity_id ?? '',
  entityType: row.entity_type ?? 'report',
  id: row.id ?? '',
  metadata: row.metadata ?? undefined,
  riskLevel: row.risk_level ?? 'normal',
  sessionId: row.session_id ?? undefined,
});

const toCustomerProfiles = (rows) =>
  rows.reduce((profiles, row) => {
    const phone = row.phone ?? '';

    if (!phone) {
      return profiles;
    }

    profiles[phone] = {
      displayName: row.display_name ?? undefined,
      lastContactedAt: row.last_contacted_at ?? undefined,
      note: row.note ?? undefined,
      phone,
      updatedAt: row.updated_at ?? row.created_at ?? new Date().toISOString(),
    };

    return profiles;
  }, {});

const createSummary = (payload) => ({
  auditEvents: payload.auditEvents.length,
  cashClosures: payload.cashClosures.length,
  categories: payload.categories.length,
  customerProfiles: Object.keys(payload.customerProfiles).length,
  orders: payload.orders.length,
  products: payload.products.length,
  stockMovements: payload.stockMovements.length,
});

const criticalChecks = (payload) => {
  const paymentCount = payload.orders.filter((order) => order.paymentMethod && order.paymentStatus).length +
    payload.cashClosures.reduce((count, closure) => count + closure.payments.length, 0);
  const checks = [
    { count: payload.products.length, label: 'productos' },
    { count: payload.orders.length, label: 'pedidos' },
    { count: payload.cashClosures.length, label: 'caja' },
    { count: Object.keys(payload.customerProfiles).length, label: 'clientes' },
    { count: paymentCount, label: 'pagos' },
    { count: payload.stockMovements.length, label: 'stock' },
  ];

  return checks.map((check) => ({
    ...check,
    minimum: 1,
    ready: check.count >= 1,
  }));
};

const writeReport = (report) => {
  const reportPath = path.join(rootDir, 'docs', 'staging-backup-drill-report.json');

  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
};

const main = async () => {
  const [
    categories,
    productRows,
    orderRows,
    stockRows,
    auditRows,
    cashRows,
    customerRows,
  ] = await Promise.all([
    restFetch('categories?select=*&order=name.asc'),
    restFetch('products?select=*&order=name.asc'),
    restFetch('orders?select=*,order_items(*)&order=created_at.desc&limit=100'),
    restFetch('stock_movements?select=*&order=created_at.desc&limit=120'),
    restFetch('audit_events?select=*&order=created_at.desc&limit=120'),
    restFetch('cash_closures?select=*&order=closed_at.desc&limit=60'),
    restFetch('customer_profiles?select=*&order=updated_at.desc&limit=100'),
  ]);
  const payload = {
    auditEvents: auditRows.map(toAuditEvent),
    cashClosures: cashRows.map(toCashClosure),
    categories,
    createdAt: new Date().toISOString(),
    customerProfiles: toCustomerProfiles(customerRows),
    orders: orderRows.map(toOrder),
    products: productRows.map(toProduct),
    schemaVersion: 2,
    source: 'appmayda-admin',
    stockMovements: stockRows.map(toStockMovement),
  };
  const summary = createSummary(payload);
  const checks = criticalChecks(payload);
  const failedChecks = checks.filter((check) => !check.ready);
  const report = {
    checkedAt: new Date().toISOString(),
    checks,
    canRestoreCriticalDatasets: failedChecks.length === 0,
    summary,
  };

  writeReport(report);

  if (failedChecks.length > 0) {
    console.error('Staging backup recovery drill failed:');
    failedChecks.forEach((check) => {
      console.error(`- ${check.label}: requiere ${check.minimum}, staging contiene ${check.count}.`);
    });
    process.exit(1);
  }

  console.log(
    [
      'Staging backup recovery drill passed.',
      `Productos: ${summary.products}.`,
      `Pedidos: ${summary.orders}.`,
      `Caja: ${summary.cashClosures}.`,
      `Clientes: ${summary.customerProfiles}.`,
      `Stock: ${summary.stockMovements}.`,
    ].join(' '),
  );
};

main().catch((error) => {
  console.error('Staging backup recovery drill failed:');
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
