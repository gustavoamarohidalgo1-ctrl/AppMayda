import type { AdminOrder } from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { CustomerProfile } from '../services/customerProfileService';
import type { StockMovement } from '../services/inventoryService';
import type { Category, Product } from '../types/shop';

export const ADMIN_BACKUP_SCHEMA_VERSION = 2;
export const ADMIN_BACKUP_AUTO_INTERVAL_MS = 24 * 60 * 60 * 1000;
const SUPPORTED_ADMIN_BACKUP_SCHEMA_VERSIONS = [1, ADMIN_BACKUP_SCHEMA_VERSION];

export type AdminBackupSummary = {
  auditEvents: number;
  cashClosures: number;
  categories: number;
  customerProfiles: number;
  orders: number;
  products: number;
  stockMovements: number;
};

export type AdminBackupPayload = {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  categories: Category[];
  createdAt: string;
  customerProfiles: Record<string, CustomerProfile>;
  orders: AdminOrder[];
  products: Product[];
  schemaVersion: typeof ADMIN_BACKUP_SCHEMA_VERSION;
  source: 'appmayda-admin';
  stockMovements: StockMovement[];
  summary: AdminBackupSummary;
};

export type AdminBackupValidation = {
  errors: string[];
  payload?: AdminBackupPayload;
  summary?: AdminBackupSummary;
  valid: boolean;
};

export type CatalogRestorePreview = {
  createdProducts: number;
  removedProducts: number;
  restoredProducts: number;
  updatedProducts: number;
};

export type AdminBackupRecoveryDataset =
  | 'auditEvents'
  | 'cashClosures'
  | 'categories'
  | 'customerProfiles'
  | 'orders'
  | 'products'
  | 'stockMovements';

export type AdminBackupRecoveryDrillIssue = {
  dataset: AdminBackupRecoveryDataset | 'backup';
  message: string;
  severity: 'error' | 'warning';
};

export type AdminBackupRecoveryDrillDatasetReport = {
  backupCount: number;
  currentCount: number;
  dataset: AdminBackupRecoveryDataset;
  willCreate: number;
  willRemove: number;
  willReplace: boolean;
  willUpdate: number;
};

export type AdminBackupCriticalDataset = 'cash' | 'customers' | 'orders' | 'payments' | 'products' | 'stock';

export type AdminBackupRecoveryReadinessLine = {
  backupCount: number;
  dataset: AdminBackupCriticalDataset;
  label: string;
  minimumCount: number;
  ready: boolean;
};

export type AdminBackupRecoveryMinimums = Partial<Record<AdminBackupCriticalDataset, number>>;

export type AdminBackupRecoveryDrillReport = {
  canRestore: boolean;
  checkedAt: string;
  criticalReadiness: AdminBackupRecoveryReadinessLine[];
  datasets: AdminBackupRecoveryDrillDatasetReport[];
  errors: AdminBackupRecoveryDrillIssue[];
  payloadCreatedAt?: string;
  summary: AdminBackupSummary;
  warnings: AdminBackupRecoveryDrillIssue[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isOptionalFiniteNumber = (value: unknown) => value === undefined || isFiniteNumber(value);

const cloneJson = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value)) as Value;

const escapeCsvValue = (value: string) => `"${value.replace(/"/g, '""')}"`;

const findDuplicateValues = <Item>(items: Item[], getValue: (item: Item) => string | undefined) => {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  items.forEach((item) => {
    const value = getValue(item)?.trim();

    if (!value) {
      return;
    }

    if (seen.has(value)) {
      duplicates.add(value);
      return;
    }

    seen.add(value);
  });

  return [...duplicates];
};

const validateProduct = (value: unknown, index: number) => {
  const errors: string[] = [];

  if (!isRecord(value)) {
    return [`Producto ${index + 1}: formato invalido.`];
  }

  if (!isNonEmptyString(value.id)) {
    errors.push(`Producto ${index + 1}: falta id.`);
  }

  if (!isNonEmptyString(value.name)) {
    errors.push(`Producto ${index + 1}: falta nombre.`);
  }

  const price = value.price;
  const stock = value.stock;

  if (!isFiniteNumber(price) || price < 0) {
    errors.push(`Producto ${index + 1}: precio invalido.`);
  }

  if (!isFiniteNumber(stock) || stock < 0) {
    errors.push(`Producto ${index + 1}: stock invalido.`);
  }

  if (typeof value.active !== 'boolean') {
    errors.push(`Producto ${index + 1}: visibilidad invalida.`);
  }

  if (!isNonEmptyString(value.categoryId)) {
    errors.push(`Producto ${index + 1}: categoria invalida.`);
  }

  if (!isNonEmptyString(value.description)) {
    errors.push(`Producto ${index + 1}: descripcion invalida.`);
  }

  if (!isNonEmptyString(value.imageUrl)) {
    errors.push(`Producto ${index + 1}: imagen invalida.`);
  }

  if (!isNonEmptyString(value.unit)) {
    errors.push(`Producto ${index + 1}: unidad invalida.`);
  }

  if (!isOptionalFiniteNumber(value.cost) || (typeof value.cost === 'number' && value.cost < 0)) {
    errors.push(`Producto ${index + 1}: costo invalido.`);
  }

  if (!isOptionalFiniteNumber(value.oldPrice) || (typeof value.oldPrice === 'number' && value.oldPrice < 0)) {
    errors.push(`Producto ${index + 1}: precio anterior invalido.`);
  }

  if (!isOptionalFiniteNumber(value.minStock) || (typeof value.minStock === 'number' && value.minStock < 0)) {
    errors.push(`Producto ${index + 1}: stock minimo invalido.`);
  }

  return errors;
};

const createSummary = ({
  auditEvents,
  cashClosures,
  categories,
  customerProfiles,
  orders,
  products,
  stockMovements,
}: Pick<
  AdminBackupPayload,
  'auditEvents' | 'cashClosures' | 'categories' | 'customerProfiles' | 'orders' | 'products' | 'stockMovements'
>): AdminBackupSummary => ({
  auditEvents: auditEvents.length,
  cashClosures: cashClosures.length,
  categories: categories.length,
  customerProfiles: Object.keys(customerProfiles).length,
  orders: orders.length,
  products: products.length,
  stockMovements: stockMovements.length,
});

export const createAdminBackupPayload = ({
  auditEvents,
  cashClosures,
  categories,
  createdAt = new Date().toISOString(),
  customerProfiles,
  orders,
  products,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  categories: Category[];
  createdAt?: string;
  customerProfiles: Record<string, CustomerProfile>;
  orders: AdminOrder[];
  products: Product[];
  stockMovements: StockMovement[];
}): AdminBackupPayload => {
  const backupData = {
    auditEvents: cloneJson(auditEvents),
    cashClosures: cloneJson(cashClosures),
    categories: cloneJson(categories),
    customerProfiles: cloneJson(customerProfiles),
    orders: cloneJson(orders),
    products: cloneJson(products),
    stockMovements: cloneJson(stockMovements),
  };

  return {
    ...backupData,
    createdAt,
    schemaVersion: ADMIN_BACKUP_SCHEMA_VERSION,
    source: 'appmayda-admin',
    summary: createSummary(backupData),
  };
};

export const createAdminBackupJson = (payload: AdminBackupPayload) => JSON.stringify(payload, null, 2);

export const createAdminBackupFileName = (createdAt: string, prefix = 'appmayda-respaldo') => {
  const safeDate = createdAt.replace(/[:.]/g, '-');

  return `${prefix}-${safeDate}.json`;
};

export const validateAdminBackupPayload = (value: unknown): AdminBackupValidation => {
  const errors: string[] = [];

  if (!isRecord(value)) {
    return { errors: ['El respaldo no tiene formato JSON de objeto.'], valid: false };
  }

  if (!SUPPORTED_ADMIN_BACKUP_SCHEMA_VERSIONS.includes(Number(value.schemaVersion))) {
    errors.push(`Version de respaldo no soportada: ${String(value.schemaVersion ?? 'sin version')}.`);
  }

  if (value.source !== 'appmayda-admin') {
    errors.push('El respaldo no fue generado por AppMayda Admin.');
  }

  const createdAt = isNonEmptyString(value.createdAt) ? value.createdAt : '';

  if (!createdAt || Number.isNaN(Date.parse(createdAt))) {
    errors.push('Fecha de respaldo invalida.');
  }

  const products = Array.isArray(value.products) ? value.products : [];
  const orders = Array.isArray(value.orders) ? value.orders : [];
  const cashClosures = Array.isArray(value.cashClosures) ? value.cashClosures : [];
  const categories = Array.isArray(value.categories) ? value.categories : [];
  const stockMovements = Array.isArray(value.stockMovements) ? value.stockMovements : [];
  const auditEvents = Array.isArray(value.auditEvents) ? value.auditEvents : [];
  const customerProfiles = isRecord(value.customerProfiles)
    ? value.customerProfiles as Record<string, CustomerProfile>
    : {};

  if (!Array.isArray(value.products)) {
    errors.push('El respaldo no contiene productos.');
  }

  if (!Array.isArray(value.orders)) {
    errors.push('El respaldo no contiene pedidos.');
  }

  if (!Array.isArray(value.stockMovements)) {
    errors.push('El respaldo no contiene movimientos de stock.');
  }

  if (!Array.isArray(value.auditEvents)) {
    errors.push('El respaldo no contiene auditoria.');
  }

  if (!Array.isArray(value.cashClosures) && Number(value.schemaVersion) >= 2) {
    errors.push('El respaldo no contiene cierres de caja.');
  }

  if (!isRecord(value.customerProfiles)) {
    errors.push('El respaldo no contiene clientes.');
  }

  products.forEach((product, index) => {
    errors.push(...validateProduct(product, index));
  });

  if (errors.length > 0) {
    return {
      errors,
      summary: createSummary({ auditEvents, cashClosures, categories, customerProfiles, orders, products: products as Product[], stockMovements }),
      valid: false,
    };
  }

  const payload: AdminBackupPayload = {
    auditEvents: auditEvents as AuditEvent[],
    cashClosures: cashClosures as CashClosure[],
    categories: categories as Category[],
    createdAt,
    customerProfiles,
    orders: orders as AdminOrder[],
    products: products as Product[],
    schemaVersion: ADMIN_BACKUP_SCHEMA_VERSION,
    source: 'appmayda-admin',
    stockMovements: stockMovements as StockMovement[],
    summary: createSummary({ auditEvents, cashClosures, categories, customerProfiles, orders, products: products as Product[], stockMovements }),
  };

  return {
    errors: [],
    payload,
    summary: payload.summary,
    valid: true,
  };
};

export const parseAdminBackupJson = (value: string): AdminBackupValidation => {
  try {
    return validateAdminBackupPayload(JSON.parse(value));
  } catch {
    return { errors: ['El texto pegado no es JSON valido.'], valid: false };
  }
};

export const createCatalogRestorePreview = (
  payload: AdminBackupPayload,
  currentProducts: Product[],
): CatalogRestorePreview => {
  const currentIds = new Set(currentProducts.map((product) => product.id));
  const restoredIds = new Set(payload.products.map((product) => product.id));
  const updatedProducts = payload.products.filter((product) => currentIds.has(product.id)).length;
  const createdProducts = payload.products.length - updatedProducts;
  const removedProducts = currentProducts.filter((product) => !restoredIds.has(product.id)).length;

  return {
    createdProducts,
    removedProducts,
    restoredProducts: payload.products.length,
    updatedProducts,
  };
};

const createDatasetReport = (
  dataset: AdminBackupRecoveryDataset,
  backupCount: number,
  currentCount: number,
  {
    willCreate = 0,
    willRemove = 0,
    willUpdate = 0,
    willReplace = true,
  }: Partial<Pick<AdminBackupRecoveryDrillDatasetReport, 'willCreate' | 'willRemove' | 'willReplace' | 'willUpdate'>> = {},
): AdminBackupRecoveryDrillDatasetReport => ({
  backupCount,
  currentCount,
  dataset,
  willCreate,
  willRemove,
  willReplace,
  willUpdate,
});

const createEmptySummary = (): AdminBackupSummary => ({
  auditEvents: 0,
  cashClosures: 0,
  categories: 0,
  customerProfiles: 0,
  orders: 0,
  products: 0,
  stockMovements: 0,
});

const addRecoveryIssue = (
  issues: AdminBackupRecoveryDrillIssue[],
  dataset: AdminBackupRecoveryDrillIssue['dataset'],
  message: string,
  severity: AdminBackupRecoveryDrillIssue['severity'],
) => {
  issues.push({ dataset, message, severity });
};

const criticalDatasetLabels: Record<AdminBackupCriticalDataset, string> = {
  cash: 'caja',
  customers: 'clientes',
  orders: 'pedidos',
  payments: 'pagos',
  products: 'productos',
  stock: 'stock',
};

const countCriticalDataset = (payload: AdminBackupPayload, dataset: AdminBackupCriticalDataset) => {
  if (dataset === 'cash') {
    return payload.cashClosures.length;
  }

  if (dataset === 'customers') {
    return Object.keys(payload.customerProfiles).length;
  }

  if (dataset === 'orders') {
    return payload.orders.length;
  }

  if (dataset === 'payments') {
    return payload.orders.filter((order) => order.paymentMethod && order.paymentStatus).length +
      payload.cashClosures.reduce((count, closure) => count + closure.payments.length, 0);
  }

  if (dataset === 'products') {
    return payload.products.length;
  }

  return payload.stockMovements.length;
};

const buildCriticalReadiness = (
  payload: AdminBackupPayload,
  minimums: AdminBackupRecoveryMinimums = {},
): AdminBackupRecoveryReadinessLine[] =>
  (Object.keys(criticalDatasetLabels) as AdminBackupCriticalDataset[]).map((dataset) => {
    const backupCount = countCriticalDataset(payload, dataset);
    const minimumCount = minimums[dataset] ?? 0;

    return {
      backupCount,
      dataset,
      label: criticalDatasetLabels[dataset],
      minimumCount,
      ready: backupCount >= minimumCount,
    };
  });

export const runAdminBackupRecoveryDrill = ({
  backup,
  checkedAt = new Date().toISOString(),
  currentState = {},
  minimumCriticalCounts = {},
}: {
  backup: unknown;
  checkedAt?: string;
  currentState?: Partial<
    Pick<
      AdminBackupPayload,
      'auditEvents' | 'cashClosures' | 'categories' | 'customerProfiles' | 'orders' | 'products' | 'stockMovements'
    >
  >;
  minimumCriticalCounts?: AdminBackupRecoveryMinimums;
}): AdminBackupRecoveryDrillReport => {
  const declaredSummary = isRecord(backup) && isRecord(backup.summary) ? backup.summary : null;
  const validation = validateAdminBackupPayload(backup);
  const errors: AdminBackupRecoveryDrillIssue[] = [];
  const warnings: AdminBackupRecoveryDrillIssue[] = [];

  if (!validation.valid || !validation.payload) {
    validation.errors.forEach((error) => addRecoveryIssue(errors, 'backup', error, 'error'));

    return {
      canRestore: false,
      checkedAt,
      criticalReadiness: [],
      datasets: [],
      errors,
      summary: validation.summary ?? createEmptySummary(),
      warnings,
    };
  }

  const payload = validation.payload;
  const catalogPreview = createCatalogRestorePreview(payload, currentState.products ?? []);
  const summaryFromPayload = createSummary(payload);
  const payloadProductIds = new Set(payload.products.map((product) => product.id));
  const criticalReadiness = buildCriticalReadiness(payload, minimumCriticalCounts);
  const datasets: AdminBackupRecoveryDrillDatasetReport[] = [
    createDatasetReport('products', payload.products.length, currentState.products?.length ?? 0, {
      willCreate: catalogPreview.createdProducts,
      willRemove: catalogPreview.removedProducts,
      willReplace: false,
      willUpdate: catalogPreview.updatedProducts,
    }),
    createDatasetReport('orders', payload.orders.length, currentState.orders?.length ?? 0),
    createDatasetReport('customerProfiles', Object.keys(payload.customerProfiles).length, Object.keys(currentState.customerProfiles ?? {}).length),
    createDatasetReport('stockMovements', payload.stockMovements.length, currentState.stockMovements?.length ?? 0),
    createDatasetReport('cashClosures', payload.cashClosures.length, currentState.cashClosures?.length ?? 0),
    createDatasetReport('categories', payload.categories.length, currentState.categories?.length ?? 0),
    createDatasetReport('auditEvents', payload.auditEvents.length, currentState.auditEvents?.length ?? 0),
  ];

  (Object.keys(summaryFromPayload) as Array<keyof AdminBackupSummary>).forEach((key) => {
    const declaredValue = declaredSummary?.[key];
    const summaryValue = typeof declaredValue === 'number' ? declaredValue : payload.summary[key];

    if (summaryValue !== summaryFromPayload[key]) {
      addRecoveryIssue(
        errors,
        'backup',
        `Resumen inconsistente en ${key}: dice ${summaryValue}, contiene ${summaryFromPayload[key]}.`,
        'error',
      );
    }
  });

  [
    { dataset: 'products' as const, duplicates: findDuplicateValues(payload.products, (item) => item.id) },
    { dataset: 'orders' as const, duplicates: findDuplicateValues(payload.orders, (item) => item.id) },
    { dataset: 'categories' as const, duplicates: findDuplicateValues(payload.categories, (item) => item.id) },
    { dataset: 'stockMovements' as const, duplicates: findDuplicateValues(payload.stockMovements, (item) => item.id) },
    { dataset: 'cashClosures' as const, duplicates: findDuplicateValues(payload.cashClosures, (item) => item.id) },
    { dataset: 'auditEvents' as const, duplicates: findDuplicateValues(payload.auditEvents, (item) => item.id) },
  ].forEach(({ dataset, duplicates }) => {
    if (duplicates.length > 0) {
      addRecoveryIssue(errors, dataset, `IDs duplicados: ${duplicates.slice(0, 5).join(', ')}.`, 'error');
    }
  });

  payload.orders.forEach((order) => {
    if (!order.id.trim()) {
      addRecoveryIssue(errors, 'orders', 'Hay un pedido sin id.', 'error');
    }

    if (order.total < 0) {
      addRecoveryIssue(errors, 'orders', `Pedido ${order.id} tiene total negativo.`, 'error');
    }

    order.items.forEach((item) => {
      if (!payloadProductIds.has(item.productId)) {
        addRecoveryIssue(
          warnings,
          'orders',
          `Pedido ${order.id} referencia producto historico ${item.productId} que no esta en catalogo.`,
          'warning',
        );
      }
    });
  });

  payload.stockMovements.forEach((movement) => {
    if (!payloadProductIds.has(movement.productId)) {
      addRecoveryIssue(
        warnings,
        'stockMovements',
        `Movimiento ${movement.id} referencia producto ${movement.productId} fuera del catalogo restaurado.`,
        'warning',
      );
    }
  });

  payload.cashClosures.forEach((closure) => {
    if (!closure.businessDate || Number.isNaN(Date.parse(`${closure.businessDate}T00:00:00.000Z`))) {
      addRecoveryIssue(errors, 'cashClosures', `Cierre ${closure.id} tiene fecha de negocio invalida.`, 'error');
    }
  });

  criticalReadiness.forEach((line) => {
    if (!line.ready) {
      addRecoveryIssue(
        errors,
        'backup',
        `Dataset critico ${line.label}: requiere ${line.minimumCount}, respaldo contiene ${line.backupCount}.`,
        'error',
      );
    }
  });

  return {
    canRestore: errors.length === 0,
    checkedAt,
    criticalReadiness,
    datasets,
    errors,
    payloadCreatedAt: payload.createdAt,
    summary: payload.summary,
    warnings,
  };
};

export const createStockMovementsCsv = (movements: StockMovement[]) => {
  const headers = [
    'id',
    'createdAt',
    'productId',
    'productName',
    'type',
    'quantity',
    'previousStock',
    'nextStock',
    'reason',
  ];
  const rows = [
    headers,
    ...movements.map((movement) => [
      movement.id,
      movement.createdAt,
      movement.productId,
      movement.productName,
      movement.type,
      String(movement.quantity),
      String(movement.previousStock),
      String(movement.nextStock),
      movement.reason,
    ]),
  ];

  return rows.map((row) => row.map(escapeCsvValue).join(',')).join('\n');
};

export const shouldCreateAutomaticAdminBackup = (
  records: Array<{ createdAt: string; reason: string }>,
  now = new Date(),
  intervalMs = ADMIN_BACKUP_AUTO_INTERVAL_MS,
) => {
  const latestAutomaticRecord = [...records]
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt))
    .find((record) => record.reason.startsWith('automatic_'));

  if (!latestAutomaticRecord) {
    return true;
  }

  const latestTimestamp = Date.parse(latestAutomaticRecord.createdAt);

  return Number.isNaN(latestTimestamp) || now.getTime() - latestTimestamp >= intervalMs;
};
