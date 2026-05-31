import type { AdminRole } from '../services/adminAuthService';
import type { AdminOrder } from '../services/adminOrderService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { Product } from '../types/shop';
import {
  adminFieldPermissionLabels,
  adminTabs,
  canRoleAccessField,
  canRoleAccessTab,
  getDefaultTabForRole,
  getRoleFieldPermissions,
  getRolePermissions,
  roleLabels,
  type AdminFieldPermission,
  type AdminPermission,
  type AdminTab,
} from './adminPermissions';
import type { AppErrorEvent } from './errorMonitoring';
import { normalizeStoreId } from './multiStore';
import type { OperationalEventLedgerLine, OperationalEventLedgerReport } from './operationalEventLedger';
import type { OutboxEntry } from './outbox';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { SupportArea } from './supportCenter';

export type ReliabilityTone = 'green' | 'red' | 'yellow';
export type ReliabilitySeverity = 'critical' | 'high' | 'low' | 'medium';

export type DataContractEntity =
  | 'cash_closure'
  | 'order'
  | 'payment'
  | 'product'
  | 'rpc_payload'
  | 'stock_movement';

export type DataContractIssue = {
  actual: string;
  detail: string;
  entity: DataContractEntity;
  entityId: string;
  expected: string;
  field: string;
  id: string;
  severity: Exclude<ReliabilitySeverity, 'critical'>;
  suggestedAction: string;
};

export type DataContractRpcPayload = {
  action: string;
  body: Record<string, unknown>;
  id: string;
  numericFields?: string[];
  requiredFields: string[];
};

export type DataContractReport = {
  generatedAt: string;
  issues: DataContractIssue[];
  summary: {
    cashClosureIssueCount: number;
    checkedCount: number;
    errorCount: number;
    orderIssueCount: number;
    paymentIssueCount: number;
    productIssueCount: number;
    rpcPayloadIssueCount: number;
    stockMovementIssueCount: number;
    warningCount: number;
  };
  tone: ReliabilityTone;
};

export type OperationalReplayLine = {
  actor: string;
  at: string;
  detail: string;
  id: string;
  source: string;
  status: 'broken' | 'ok' | 'warning';
  title: string;
  version: number;
};

export type OperationalReplayReport = {
  entityId: string;
  entityType: string;
  generatedAt: string;
  lines: OperationalReplayLine[];
  summary: {
    brokenCount: number;
    eventCount: number;
    firstEventAt?: string;
    lastEventAt?: string;
    latestVersion: number;
    warningCount: number;
  };
  tone: ReliabilityTone;
};

export type RoleChangeSimulationLine = {
  detail: string;
  key: AdminPermission | AdminFieldPermission | AdminTab;
  label: string;
  type: 'field' | 'permission' | 'tab';
};

export type RoleChangeSimulationReport = {
  currentRole: AdminRole;
  generatedAt: string;
  storeId: string;
  summary: {
    addedCount: number;
    defaultTabAfter: AdminTab;
    defaultTabBefore: AdminTab;
    removedCount: number;
    risk: ReliabilityTone;
    sensitiveFieldCount: number;
  };
  targetRole: AdminRole;
  userEmail: string;
  visibleAfter: RoleChangeSimulationLine[];
  visibleBefore: RoleChangeSimulationLine[];
  wouldGain: RoleChangeSimulationLine[];
  wouldLose: RoleChangeSimulationLine[];
};

export type InternalSupportCaseSource = 'app_error' | 'cash' | 'claim' | 'payment' | 'stock' | 'sync';
export type InternalSupportCaseStatus = 'open' | 'resolved' | 'review';

export type InternalSupportCase = {
  actionLabel: string;
  assignedArea: SupportArea;
  createdAt: string;
  detail: string;
  entityId: string;
  evidence: Record<string, unknown>;
  id: string;
  severity: ReliabilitySeverity;
  source: InternalSupportCaseSource;
  status: InternalSupportCaseStatus;
  targetTab: AdminTab;
  title: string;
};

export type InternalSupportCenterReport = {
  cases: InternalSupportCase[];
  generatedAt: string;
  summary: {
    appErrorCaseCount: number;
    cashCaseCount: number;
    criticalCount: number;
    openCount: number;
    paymentCaseCount: number;
    stockCaseCount: number;
    syncCaseCount: number;
    totalCases: number;
  };
};

export type SafeDebugBundle = {
  generatedAt: string;
  metadata: {
    appSurface: 'admin' | 'customer' | 'shared';
    appVersion: string;
    role?: AdminRole;
    sessionId?: string;
    storeId: string;
  };
  redaction: {
    maskedEmailCount: number;
    maskedPhoneCount: number;
    removesCustomerNames: boolean;
    removesPaymentProofUrls: boolean;
  };
  sections: {
    appErrors: Array<Pick<AppErrorEvent, 'appSurface' | 'createdAt' | 'id' | 'screen' | 'severity'> & { message: string }>;
    counts: Record<string, number>;
    featureFlags: Record<string, boolean>;
    outbox: {
      conflictCount: number;
      failedCount: number;
      queuedCount: number;
      total: number;
    };
    recentAudit: Array<Pick<AuditEvent, 'action' | 'createdAt' | 'entityType' | 'riskLevel'> & { actorEmail: string; entityId: string }>;
  };
};

export type SyntheticCheckKey =
  | 'admin_catalog_load'
  | 'admin_login'
  | 'catalog_load'
  | 'customer_order_create'
  | 'order_status_change'
  | 'payment_proof_upload';
export type SyntheticCheckStatus = 'failed' | 'ok' | 'pending' | 'warning';

export type SyntheticProbeResult = {
  detail: string;
  key: SyntheticCheckKey;
  latencyMs?: number;
  ranAt: string;
  status: SyntheticCheckStatus;
};

export type SyntheticMonitoringReport = {
  generatedAt: string;
  probes: SyntheticProbeResult[];
  summary: {
    failedCount: number;
    okCount: number;
    pendingCount: number;
    p95LatencyMs: number;
    staleCount: number;
    warningCount: number;
  };
  tone: ReliabilityTone;
};

export type ReleaseGatePlatform = 'android' | 'ios' | 'web';
export type ReleaseGateCheckKey =
  | 'assets'
  | 'crash_free'
  | 'domain_tests'
  | 'env'
  | 'expo_sdk_54'
  | 'mobile_e2e'
  | 'mobile_evidence'
  | 'schema_migrations'
  | 'web_e2e';
export type ReleaseGateStatus = 'blocked' | 'passed' | 'review';

export type ReleaseGateEvidence = {
  detail: string;
  key: ReleaseGateCheckKey;
  status: ReleaseGateStatus;
};

export type ReleaseGateReport = {
  checks: ReleaseGateEvidence[];
  generatedAt: string;
  platform: ReleaseGatePlatform;
  summary: {
    blockedCount: number;
    passedCount: number;
    readyToRelease: boolean;
    reviewCount: number;
  };
  tone: ReliabilityTone;
};

export type TrainingStepStatus = 'done' | 'locked' | 'todo';

export type TrainingStep = {
  detail: string;
  evidenceLabel: string;
  id: string;
  order: number;
  practiceAction: string;
  status: TrainingStepStatus;
  targetTab: AdminTab;
  title: string;
};

export type TeamTrainingReport = {
  generatedAt: string;
  role: AdminRole;
  roleLabel: string;
  steps: TrainingStep[];
  summary: {
    completedCount: number;
    lockedCount: number;
    progressRate: number;
    stepCount: number;
  };
};

export type AdminReliabilitySnapshotKind =
  | 'data_contracts'
  | 'internal_support'
  | 'operational_replay'
  | 'release_gate'
  | 'role_change_simulation'
  | 'safe_debug_bundle'
  | 'synthetic_monitoring'
  | 'team_training';

export type AdminReliabilitySnapshot = {
  generatedAt: string;
  id: string;
  items: unknown[];
  kind: AdminReliabilitySnapshotKind;
  metadata: Record<string, unknown>;
  storeId: string;
  summary: Record<string, unknown>;
};

const paymentStatuses = new Set(['pending', 'review_required', 'verified', 'rejected', 'refunded']);
const orderStatuses = new Set(['pending', 'confirmed', 'ready', 'delivered', 'cancelled']);
const paymentMethods = new Set(['Efectivo', 'Yape', 'Plin']);
const allSyntheticChecks: SyntheticCheckKey[] = [
  'catalog_load',
  'customer_order_create',
  'payment_proof_upload',
  'admin_login',
  'order_status_change',
  'admin_catalog_load',
];

const severityRank: Record<ReliabilitySeverity, number> = { critical: 4, high: 3, medium: 2, low: 1 };

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getActualType = (value: unknown) =>
  Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;

const pushIssue = (
  issues: DataContractIssue[],
  issue: Omit<DataContractIssue, 'id'>,
) => {
  issues.push({
    ...issue,
    id: `contract-${issue.entity}-${issue.entityId}-${issue.field}-${issues.length + 1}`,
  });
};

const expectString = ({
  entity,
  entityId,
  field,
  issues,
  value,
}: {
  entity: DataContractEntity;
  entityId: string;
  field: string;
  issues: DataContractIssue[];
  value: unknown;
}) => {
  if (typeof value === 'string' && value.trim().length > 0) {
    return;
  }

  pushIssue(issues, {
    actual: getActualType(value),
    detail: `${field} debe ser texto no vacio.`,
    entity,
    entityId,
    expected: 'string no vacio',
    field,
    severity: 'high',
    suggestedAction: 'Normaliza el dato antes de guardar o sincronizar.',
  });
};

const expectNonNegativeNumber = ({
  entity,
  entityId,
  field,
  issues,
  value,
}: {
  entity: DataContractEntity;
  entityId: string;
  field: string;
  issues: DataContractIssue[];
  value: unknown;
}) => {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return;
  }

  pushIssue(issues, {
    actual: String(value),
    detail: `${field} debe ser numero mayor o igual a cero.`,
    entity,
    entityId,
    expected: 'number >= 0',
    field,
    severity: 'high',
    suggestedAction: 'Recalcula totales/cantidades y bloquea el payload si no cuadra.',
  });
};

const validateOrderContract = (order: AdminOrder, issues: DataContractIssue[]) => {
  expectString({ entity: 'order', entityId: order.id || 'missing-order-id', field: 'id', issues, value: order.id });
  expectString({ entity: 'order', entityId: order.id, field: 'customerName', issues, value: order.customerName });
  expectNonNegativeNumber({ entity: 'order', entityId: order.id, field: 'total', issues, value: order.total });

  if (!orderStatuses.has(order.status)) {
    pushIssue(issues, {
      actual: String(order.status),
      detail: 'Estado de pedido no reconocido.',
      entity: 'order',
      entityId: order.id,
      expected: [...orderStatuses].join(', '),
      field: 'status',
      severity: 'high',
      suggestedAction: 'Revisa mapeo local/remoto de status antes de renderizar o sincronizar.',
    });
  }

  if (!paymentStatuses.has(order.paymentStatus)) {
    pushIssue(issues, {
      actual: String(order.paymentStatus),
      detail: 'Estado de pago no reconocido.',
      entity: 'payment',
      entityId: order.id,
      expected: [...paymentStatuses].join(', '),
      field: 'paymentStatus',
      severity: 'high',
      suggestedAction: 'Bloquea el cambio de pago y registra auditoria.',
    });
  }

  if (!paymentMethods.has(order.paymentMethod)) {
    pushIssue(issues, {
      actual: String(order.paymentMethod),
      detail: 'Metodo de pago fuera del contrato.',
      entity: 'payment',
      entityId: order.id,
      expected: [...paymentMethods].join(', '),
      field: 'paymentMethod',
      severity: 'high',
      suggestedAction: 'Normaliza metodo de pago antes de conciliacion.',
    });
  }

  if ((order.paymentMethod === 'Yape' || order.paymentMethod === 'Plin') && order.paymentStatus === 'verified' && !order.paymentOperationNumber && !order.paymentProofImageUrl) {
    pushIssue(issues, {
      actual: 'sin operacion ni comprobante',
      detail: 'Pago digital verificado sin evidencia trazable.',
      entity: 'payment',
      entityId: order.id,
      expected: 'paymentOperationNumber o paymentProofImageUrl',
      field: 'paymentEvidence',
      severity: 'medium',
      suggestedAction: 'Enviar a revision de pago y pedir evidencia.',
    });
  }

  if (!Array.isArray(order.items) || order.items.length === 0) {
    pushIssue(issues, {
      actual: `${order.items?.length ?? 0} lineas`,
      detail: 'Pedido sin lineas de producto.',
      entity: 'order',
      entityId: order.id,
      expected: 'items.length > 0',
      field: 'items',
      severity: 'high',
      suggestedAction: 'No sincronizar pedidos vacios.',
    });
  }

  order.items.forEach((item, index) => {
    if (!item.productId || item.quantity <= 0 || item.price < 0) {
      pushIssue(issues, {
        actual: JSON.stringify({ productId: item.productId, quantity: item.quantity, price: item.price }),
        detail: `Linea ${index + 1} rompe contrato de item.`,
        entity: 'order',
        entityId: order.id,
        expected: 'productId no vacio, quantity > 0, price >= 0',
        field: `items.${index}`,
        severity: 'high',
        suggestedAction: 'Recalcula carrito y elimina lineas invalidas.',
      });
    }
  });
};

const validateProductContract = (product: Product, issues: DataContractIssue[]) => {
  expectString({ entity: 'product', entityId: product.id || 'missing-product-id', field: 'id', issues, value: product.id });
  expectString({ entity: 'product', entityId: product.id, field: 'name', issues, value: product.name });
  expectNonNegativeNumber({ entity: 'product', entityId: product.id, field: 'price', issues, value: product.price });
  expectNonNegativeNumber({ entity: 'product', entityId: product.id, field: 'stock', issues, value: product.stock });

  if (product.cost !== undefined && product.cost > product.price && product.active) {
    pushIssue(issues, {
      actual: `costo ${product.cost}, precio ${product.price}`,
      detail: 'Producto activo con costo mayor que precio.',
      entity: 'product',
      entityId: product.id,
      expected: 'cost <= price o producto inactivo',
      field: 'cost',
      severity: 'medium',
      suggestedAction: 'Revisar margen antes de vender.',
    });
  }

  if (product.archivedAt && product.active) {
    pushIssue(issues, {
      actual: 'archivado y activo',
      detail: 'Producto archivado sigue activo en catalogo.',
      entity: 'product',
      entityId: product.id,
      expected: 'archivedAt implica active=false',
      field: 'archivedAt',
      severity: 'medium',
      suggestedAction: 'Ocultar producto archivado o limpiar metadata.',
    });
  }
};

const validateCashContract = (closure: CashClosure, issues: DataContractIssue[]) => {
  expectString({ entity: 'cash_closure', entityId: closure.id || 'missing-cash-id', field: 'id', issues, value: closure.id });
  expectNonNegativeNumber({ entity: 'cash_closure', entityId: closure.id, field: 'expectedTotal', issues, value: closure.expectedTotal });
  expectNonNegativeNumber({ entity: 'cash_closure', entityId: closure.id, field: 'countedTotal', issues, value: closure.countedTotal });

  const expectedDifference = Math.round((closure.countedTotal - closure.expectedTotal) * 100) / 100;

  if (Math.abs(expectedDifference - closure.difference) > 0.01) {
    pushIssue(issues, {
      actual: String(closure.difference),
      detail: 'Diferencia de caja no coincide con contado - esperado.',
      entity: 'cash_closure',
      entityId: closure.id,
      expected: String(expectedDifference),
      field: 'difference',
      severity: 'high',
      suggestedAction: 'Recalcular cierre antes de bloquear pedidos del dia.',
    });
  }

  if (Math.abs(closure.difference) >= 20 && !closure.differenceReason?.trim()) {
    pushIssue(issues, {
      actual: 'sin motivo',
      detail: 'Diferencia importante de caja sin motivo.',
      entity: 'cash_closure',
      entityId: closure.id,
      expected: 'differenceReason',
      field: 'differenceReason',
      severity: 'medium',
      suggestedAction: 'Pedir motivo y aprobacion antes de cerrar.',
    });
  }
};

const validateStockMovementContract = (movement: StockMovement, issues: DataContractIssue[]) => {
  expectString({ entity: 'stock_movement', entityId: movement.id || 'missing-movement-id', field: 'id', issues, value: movement.id });
  expectString({ entity: 'stock_movement', entityId: movement.id, field: 'productId', issues, value: movement.productId });

  if (movement.previousStock + movement.quantity !== movement.nextStock) {
    pushIssue(issues, {
      actual: `${movement.previousStock} + ${movement.quantity} = ${movement.previousStock + movement.quantity}, next=${movement.nextStock}`,
      detail: 'Movimiento de stock no cuadra matematicamente.',
      entity: 'stock_movement',
      entityId: movement.id,
      expected: 'previousStock + quantity === nextStock',
      field: 'nextStock',
      severity: 'high',
      suggestedAction: 'No aplicar movimiento remoto hasta reconciliar inventario.',
    });
  }

  if (movement.nextStock < 0) {
    pushIssue(issues, {
      actual: String(movement.nextStock),
      detail: 'Movimiento deja stock negativo.',
      entity: 'stock_movement',
      entityId: movement.id,
      expected: 'nextStock >= 0',
      field: 'nextStock',
      severity: 'high',
      suggestedAction: 'Crear caso de soporte de inventario.',
    });
  }
};

const validateRpcPayloadContract = (payload: DataContractRpcPayload, issues: DataContractIssue[]) => {
  payload.requiredFields.forEach((field) => {
    if (payload.body[field] === undefined || payload.body[field] === null || payload.body[field] === '') {
      pushIssue(issues, {
        actual: getActualType(payload.body[field]),
        detail: `RPC ${payload.action} sin campo requerido ${field}.`,
        entity: 'rpc_payload',
        entityId: payload.id,
        expected: field,
        field,
        severity: 'high',
        suggestedAction: 'No enviar RPC hasta completar contrato.',
      });
    }
  });

  payload.numericFields?.forEach((field) => {
    const value = payload.body[field];

    if (typeof value !== 'number' || !Number.isFinite(value)) {
      pushIssue(issues, {
        actual: getActualType(value),
        detail: `RPC ${payload.action} espera numero en ${field}.`,
        entity: 'rpc_payload',
        entityId: payload.id,
        expected: 'number',
        field,
        severity: 'high',
        suggestedAction: 'Normalizar payload antes de llamar Supabase.',
      });
    }
  });
};

export const buildDataContractReport = ({
  cashClosures = [],
  now = new Date(),
  orders = [],
  products = [],
  rpcPayloads = [],
  stockMovements = [],
}: {
  cashClosures?: CashClosure[];
  now?: Date;
  orders?: AdminOrder[];
  products?: Product[];
  rpcPayloads?: DataContractRpcPayload[];
  stockMovements?: StockMovement[];
}): DataContractReport => {
  const issues: DataContractIssue[] = [];

  orders.forEach((order) => validateOrderContract(order, issues));
  products.forEach((product) => validateProductContract(product, issues));
  cashClosures.forEach((closure) => validateCashContract(closure, issues));
  stockMovements.forEach((movement) => validateStockMovementContract(movement, issues));
  rpcPayloads.forEach((payload) => validateRpcPayloadContract(payload, issues));

  const errorCount = issues.filter((issue) => issue.severity === 'high').length;
  const warningCount = issues.filter((issue) => issue.severity === 'medium' || issue.severity === 'low').length;

  return {
    generatedAt: now.toISOString(),
    issues,
    summary: {
      cashClosureIssueCount: issues.filter((issue) => issue.entity === 'cash_closure').length,
      checkedCount: orders.length + products.length + cashClosures.length + stockMovements.length + rpcPayloads.length,
      errorCount,
      orderIssueCount: issues.filter((issue) => issue.entity === 'order').length,
      paymentIssueCount: issues.filter((issue) => issue.entity === 'payment').length,
      productIssueCount: issues.filter((issue) => issue.entity === 'product').length,
      rpcPayloadIssueCount: issues.filter((issue) => issue.entity === 'rpc_payload').length,
      stockMovementIssueCount: issues.filter((issue) => issue.entity === 'stock_movement').length,
      warningCount,
    },
    tone: errorCount > 0 ? 'red' : warningCount > 0 ? 'yellow' : 'green',
  };
};

const isReplayMatch = (event: OperationalEventLedgerLine, entityType: string, entityId: string) =>
  (event.entityType === entityType && event.entityId === entityId) ||
  event.relatedOrderId === entityId ||
  event.entityId === entityId;

export const buildOperationalReplayReport = ({
  entityId,
  entityType,
  ledgerReport,
  now = new Date(),
}: {
  entityId: string;
  entityType: string;
  ledgerReport: OperationalEventLedgerReport;
  now?: Date;
}): OperationalReplayReport => {
  const lines = ledgerReport.events
    .filter((event) => isReplayMatch(event, entityType, entityId))
    .sort((first, second) => parseTime(first.occurredAt) - parseTime(second.occurredAt) || first.version - second.version)
    .map<OperationalReplayLine>((event) => ({
      actor: event.actor,
      at: event.occurredAt,
      detail: event.consistencyIssue ? `${event.detail}. ${event.consistencyIssue}` : event.detail,
      id: event.id,
      source: event.source,
      status: event.consistencyStatus,
      title: event.title,
      version: event.version,
    }));
  const brokenCount = lines.filter((line) => line.status === 'broken').length;
  const warningCount = lines.filter((line) => line.status === 'warning').length;

  return {
    entityId,
    entityType,
    generatedAt: now.toISOString(),
    lines,
    summary: {
      brokenCount,
      eventCount: lines.length,
      firstEventAt: lines[0]?.at,
      lastEventAt: lines.at(-1)?.at,
      latestVersion: lines.at(-1)?.version ?? 0,
      warningCount,
    },
    tone: brokenCount > 0 ? 'red' : warningCount > 0 ? 'yellow' : 'green',
  };
};

const permissionLine = (permission: AdminPermission): RoleChangeSimulationLine => ({
  detail: `Permiso ${permission}.`,
  key: permission,
  label: permission,
  type: 'permission',
});

const fieldLine = (field: AdminFieldPermission): RoleChangeSimulationLine => ({
  detail: `Campo sensible: ${adminFieldPermissionLabels[field]}.`,
  key: field,
  label: adminFieldPermissionLabels[field],
  type: 'field',
});

const tabLine = (tab: AdminTab): RoleChangeSimulationLine => ({
  detail: `Pantalla visible: ${tab}.`,
  key: tab,
  label: tab,
  type: 'tab',
});

export const buildRoleChangeSimulationReport = ({
  currentRole,
  now = new Date(),
  storeId,
  targetRole,
  userEmail,
}: {
  currentRole: AdminRole;
  now?: Date;
  storeId?: string;
  targetRole: AdminRole;
  userEmail: string;
}): RoleChangeSimulationReport => {
  const currentPermissions = new Set(getRolePermissions(currentRole));
  const targetPermissions = new Set(getRolePermissions(targetRole));
  const currentFields = new Set(getRoleFieldPermissions(currentRole));
  const targetFields = new Set(getRoleFieldPermissions(targetRole));
  const currentTabs = new Set(adminTabs.filter((tab) => canRoleAccessTab(currentRole, tab)));
  const targetTabs = new Set(adminTabs.filter((tab) => canRoleAccessTab(targetRole, tab)));
  const permissionGain = [...targetPermissions].filter((permission) => !currentPermissions.has(permission)).map(permissionLine);
  const permissionLoss = [...currentPermissions].filter((permission) => !targetPermissions.has(permission)).map(permissionLine);
  const fieldGain = [...targetFields].filter((field) => !currentFields.has(field)).map(fieldLine);
  const fieldLoss = [...currentFields].filter((field) => !targetFields.has(field)).map(fieldLine);
  const tabGain = [...targetTabs].filter((tab) => !currentTabs.has(tab)).map(tabLine);
  const tabLoss = [...currentTabs].filter((tab) => !targetTabs.has(tab)).map(tabLine);
  const wouldGain = [...permissionGain, ...fieldGain, ...tabGain];
  const wouldLose = [...permissionLoss, ...fieldLoss, ...tabLoss];
  const sensitiveFieldCount = [...targetFields].filter((field) => canRoleAccessField(targetRole, field)).length;
  const risk: ReliabilityTone =
    targetRole === 'owner' || permissionGain.length >= 6 || fieldGain.length >= 3
      ? 'red'
      : permissionGain.length > 0 || fieldGain.length > 0
        ? 'yellow'
        : 'green';

  return {
    currentRole,
    generatedAt: now.toISOString(),
    storeId: normalizeStoreId(storeId),
    summary: {
      addedCount: wouldGain.length,
      defaultTabAfter: getDefaultTabForRole(targetRole),
      defaultTabBefore: getDefaultTabForRole(currentRole),
      removedCount: wouldLose.length,
      risk,
      sensitiveFieldCount,
    },
    targetRole,
    userEmail,
    visibleAfter: [...targetPermissions].map(permissionLine).concat([...targetFields].map(fieldLine), [...targetTabs].map(tabLine)),
    visibleBefore: [...currentPermissions].map(permissionLine).concat([...currentFields].map(fieldLine), [...currentTabs].map(tabLine)),
    wouldGain,
    wouldLose,
  };
};

const compareSupportCases = (first: InternalSupportCase, second: InternalSupportCase) =>
  severityRank[second.severity] - severityRank[first.severity] ||
  parseTime(first.createdAt) - parseTime(second.createdAt) ||
  first.title.localeCompare(second.title);

export const buildInternalSupportCenterReport = ({
  appErrorEvents = [],
  cashClosures = [],
  claims = [],
  now = new Date(),
  outboxEntries = [],
  paymentReconciliationReport,
  stockMovements = [],
}: {
  appErrorEvents?: AppErrorEvent[];
  cashClosures?: CashClosure[];
  claims?: Array<{
    createdAt: string;
    customerName: string;
    customerPhone: string;
    id: string;
    orderId: string;
    reason: string;
    status: string;
    total?: number;
    updatedAt?: string;
  }>;
  now?: Date;
  outboxEntries?: OutboxEntry[];
  paymentReconciliationReport?: PaymentReconciliationReport;
  stockMovements?: StockMovement[];
}): InternalSupportCenterReport => {
  const cases: InternalSupportCase[] = [];

  paymentReconciliationReport?.issues.forEach((issue) => {
    cases.push({
      actionLabel: 'Revisar pago',
      assignedArea: 'cash',
      createdAt: now.toISOString(),
      detail: issue.detail,
      entityId: issue.orderId,
      evidence: { method: issue.method, relatedOrderIds: issue.relatedOrderIds, type: issue.type },
      id: `support-payment-${issue.id}`,
      severity: issue.severity === 'high' ? 'critical' : issue.severity,
      source: 'payment',
      status: 'open',
      targetTab: 'orders',
      title: issue.title,
    });
  });

  claims
    .filter((claim) => claim.status === 'open' || claim.status === 'in_review')
    .forEach((claim) => {
      cases.push({
        actionLabel: 'Resolver reclamo',
        assignedArea: claim.reason === 'payment_issue' ? 'cash' : claim.reason === 'delayed_delivery' ? 'delivery' : 'customer_success',
        createdAt: claim.updatedAt ?? claim.createdAt,
        detail: `${claim.customerName}: ${claim.reason}.`,
        entityId: claim.orderId,
        evidence: { claimId: claim.id, customerPhone: maskPhone(claim.customerPhone), total: claim.total ?? 0 },
        id: `support-claim-${claim.id}`,
        severity: (claim.total ?? 0) >= 150 ? 'high' : 'medium',
        source: 'claim',
        status: 'open',
        targetTab: 'orders',
        title: 'Reclamo abierto',
      });
    });

  outboxEntries
    .filter((entry) => entry.status === 'failed' || entry.status === 'conflict')
    .forEach((entry) => {
      cases.push({
        actionLabel: entry.status === 'conflict' ? 'Resolver conflicto' : 'Reintentar sync',
        assignedArea: 'operations',
        createdAt: entry.updatedAt,
        detail: entry.lastError ?? entry.conflictReason ?? `Accion ${entry.actionType} no sincronizada.`,
        entityId: entry.entityId,
        evidence: { actionType: entry.actionType, attemptCount: entry.attemptCount, status: entry.status },
        id: `support-sync-${entry.id}`,
        severity: entry.status === 'conflict' ? 'high' : 'medium',
        source: 'sync',
        status: 'open',
        targetTab: 'dashboard',
        title: entry.status === 'conflict' ? 'Conflicto offline' : 'Sync fallido',
      });
    });

  stockMovements
    .filter((movement) => movement.nextStock < 0 || movement.previousStock + movement.quantity !== movement.nextStock)
    .forEach((movement) => {
      cases.push({
        actionLabel: 'Reconciliar inventario',
        assignedArea: 'inventory',
        createdAt: movement.createdAt,
        detail: `${movement.productName}: ${movement.previousStock} + ${movement.quantity} => ${movement.nextStock}.`,
        entityId: movement.productId,
        evidence: { movementId: movement.id, type: movement.type },
        id: `support-stock-${movement.id}`,
        severity: 'high',
        source: 'stock',
        status: 'open',
        targetTab: 'products',
        title: 'Stock inconsistente',
      });
    });

  cashClosures
    .filter((closure) => Math.abs(closure.difference) >= 20 || (Math.abs(closure.difference) > 0 && !closure.differenceReason?.trim()))
    .forEach((closure) => {
      cases.push({
        actionLabel: 'Revisar caja',
        assignedArea: 'cash',
        createdAt: closure.closedAt,
        detail: `${closure.businessDate}: diferencia S/ ${closure.difference.toFixed(2)}.`,
        entityId: closure.id,
        evidence: { businessDate: closure.businessDate, hasReason: Boolean(closure.differenceReason?.trim()) },
        id: `support-cash-${closure.id}`,
        severity: Math.abs(closure.difference) >= 50 ? 'critical' : 'high',
        source: 'cash',
        status: 'open',
        targetTab: 'finance',
        title: 'Diferencia de caja',
      });
    });

  appErrorEvents
    .filter((event) => event.severity === 'error' || event.severity === 'fatal')
    .forEach((event) => {
      cases.push({
        actionLabel: 'Abrir diagnostico',
        assignedArea: 'operations',
        createdAt: event.createdAt,
        detail: `${event.appSurface}/${event.screen}: ${redactSensitiveText(event.message)}`,
        entityId: event.entityId ?? event.id,
        evidence: { appVersion: event.appVersion, severity: event.severity },
        id: `support-error-${event.id}`,
        severity: event.severity === 'fatal' ? 'critical' : 'high',
        source: 'app_error',
        status: 'open',
        targetTab: 'dashboard',
        title: 'Error de app',
      });
    });

  const sortedCases = cases.sort(compareSupportCases).slice(0, 120);

  return {
    cases: sortedCases,
    generatedAt: now.toISOString(),
    summary: {
      appErrorCaseCount: sortedCases.filter((item) => item.source === 'app_error').length,
      cashCaseCount: sortedCases.filter((item) => item.source === 'cash').length,
      criticalCount: sortedCases.filter((item) => item.severity === 'critical').length,
      openCount: sortedCases.filter((item) => item.status === 'open').length,
      paymentCaseCount: sortedCases.filter((item) => item.source === 'payment').length,
      stockCaseCount: sortedCases.filter((item) => item.source === 'stock').length,
      syncCaseCount: sortedCases.filter((item) => item.source === 'sync').length,
      totalCases: sortedCases.length,
    },
  };
};

const maskEmail = (value: string) => {
  const [name = '', domain = ''] = value.split('@');

  if (!domain) {
    return 'masked-email';
  }

  return `${name.slice(0, 2)}***@${domain}`;
};

const maskPhone = (value: string) => {
  const digits = value.replace(/\D/g, '');

  return digits.length <= 4 ? '***' : `***${digits.slice(-4)}`;
};

const redactSensitiveText = (value: string) =>
  value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, 'masked-email')
    .replace(/\b\d{7,15}\b/g, 'masked-phone')
    .replace(/https?:\/\/\S+/gi, 'masked-url');

export const buildSafeDebugBundle = ({
  appErrorEvents = [],
  appSurface,
  appVersion,
  auditEvents = [],
  featureFlags = {},
  now = new Date(),
  orders = [],
  outboxEntries = [],
  products = [],
  role,
  sessionId,
  storeId,
  teamMembers = [],
}: {
  appErrorEvents?: AppErrorEvent[];
  appSurface: SafeDebugBundle['metadata']['appSurface'];
  appVersion: string;
  auditEvents?: AuditEvent[];
  featureFlags?: Record<string, boolean>;
  now?: Date;
  orders?: AdminOrder[];
  outboxEntries?: OutboxEntry[];
  products?: Product[];
  role?: AdminRole;
  sessionId?: string;
  storeId?: string;
  teamMembers?: AdminTeamMember[];
}): SafeDebugBundle => {
  const maskedEmailCount = new Set([
    ...auditEvents.map((event) => event.actorEmail).filter(Boolean),
    ...teamMembers.map((member) => member.email),
  ]).size;
  const maskedPhoneCount = new Set(orders.map((order) => order.customerPhone).filter(Boolean)).size;

  return {
    generatedAt: now.toISOString(),
    metadata: {
      appSurface,
      appVersion,
      role,
      sessionId: sessionId ? redactSensitiveText(sessionId).slice(0, 24) : undefined,
      storeId: normalizeStoreId(storeId),
    },
    redaction: {
      maskedEmailCount,
      maskedPhoneCount,
      removesCustomerNames: true,
      removesPaymentProofUrls: true,
    },
    sections: {
      appErrors: appErrorEvents.slice(0, 20).map((event) => ({
        appSurface: event.appSurface,
        createdAt: event.createdAt,
        id: event.id,
        message: redactSensitiveText(event.message).slice(0, 180),
        screen: event.screen,
        severity: event.severity,
      })),
      counts: {
        appErrors: appErrorEvents.length,
        auditEvents: auditEvents.length,
        orders: orders.length,
        products: products.length,
        teamMembers: teamMembers.length,
      },
      featureFlags,
      outbox: {
        conflictCount: outboxEntries.filter((entry) => entry.status === 'conflict').length,
        failedCount: outboxEntries.filter((entry) => entry.status === 'failed').length,
        queuedCount: outboxEntries.filter((entry) => entry.status === 'queued').length,
        total: outboxEntries.length,
      },
      recentAudit: auditEvents.slice(0, 20).map((event) => ({
        action: event.action,
        actorEmail: maskEmail(event.actorEmail),
        createdAt: event.createdAt,
        entityId: redactSensitiveText(event.entityId),
        entityType: event.entityType,
        riskLevel: event.riskLevel,
      })),
    },
  };
};

export const buildSyntheticMonitoringReport = ({
  now = new Date(),
  probeResults = [],
  staleAfterMinutes = 60,
}: {
  now?: Date;
  probeResults?: SyntheticProbeResult[];
  staleAfterMinutes?: number;
}): SyntheticMonitoringReport => {
  const resultByKey = new Map(probeResults.map((probe) => [probe.key, probe]));
  const probes = allSyntheticChecks.map<SyntheticProbeResult>((key) => {
    const result = resultByKey.get(key);

    if (result) {
      return result;
    }

    return {
      detail: 'Check pendiente de ejecucion.',
      key,
      ranAt: now.toISOString(),
      status: 'pending',
    };
  });
  const staleCutoffMs = staleAfterMinutes * 60 * 1000;
  const staleCount = probes.filter((probe) => {
    const ranAt = parseTime(probe.ranAt);

    return ranAt === 0 || now.getTime() - ranAt > staleCutoffMs;
  }).length;
  const latencies = probes
    .map((probe) => probe.latencyMs ?? 0)
    .filter((latency) => latency > 0)
    .sort((first, second) => first - second);
  const p95Index = latencies.length > 0 ? Math.min(latencies.length - 1, Math.ceil(latencies.length * 0.95) - 1) : -1;
  const failedCount = probes.filter((probe) => probe.status === 'failed').length;
  const warningCount = probes.filter((probe) => probe.status === 'warning').length + staleCount;
  const pendingCount = probes.filter((probe) => probe.status === 'pending').length;

  return {
    generatedAt: now.toISOString(),
    probes,
    summary: {
      failedCount,
      okCount: probes.filter((probe) => probe.status === 'ok').length,
      pendingCount,
      p95LatencyMs: p95Index >= 0 ? latencies[p95Index] : 0,
      staleCount,
      warningCount,
    },
    tone: failedCount > 0 ? 'red' : warningCount > 0 || pendingCount > 0 ? 'yellow' : 'green',
  };
};

const getReleaseCheck = (checks: ReleaseGateEvidence[], key: ReleaseGateCheckKey) =>
  checks.find((check) => check.key === key);

export const buildReleaseGateReport = ({
  checks = [],
  currentExpoVersion,
  expectedMigrationVersion,
  latestMigrationVersion,
  now = new Date(),
  platform,
}: {
  checks?: ReleaseGateEvidence[];
  currentExpoVersion: string;
  expectedMigrationVersion: string;
  latestMigrationVersion: string;
  now?: Date;
  platform: ReleaseGatePlatform;
}): ReleaseGateReport => {
  const resolvedChecks: ReleaseGateEvidence[] = [
    {
      detail: currentExpoVersion.startsWith('54.') || currentExpoVersion.startsWith('~54.')
        ? `Expo ${currentExpoVersion} compatible.`
        : `Expo ${currentExpoVersion} no coincide con SDK 54.`,
      key: 'expo_sdk_54',
      status: currentExpoVersion.startsWith('54.') || currentExpoVersion.startsWith('~54.') ? 'passed' : 'blocked',
    },
    {
      detail: `Base ${latestMigrationVersion}; esperado ${expectedMigrationVersion}.`,
      key: 'schema_migrations',
      status: Number(latestMigrationVersion) >= Number(expectedMigrationVersion) ? 'passed' : 'blocked',
    },
    ...(['domain_tests', 'web_e2e', 'mobile_evidence', 'mobile_e2e', 'env', 'assets', 'crash_free'] as ReleaseGateCheckKey[])
      .map((key) => getReleaseCheck(checks, key) ?? {
        detail: 'Evidencia pendiente.',
        key,
        status: (key === 'mobile_evidence' || key === 'mobile_e2e' ? 'review' : 'blocked') as ReleaseGateStatus,
      }),
  ];
  const blockedCount = resolvedChecks.filter((check) => check.status === 'blocked').length;
  const reviewCount = resolvedChecks.filter((check) => check.status === 'review').length;

  return {
    checks: resolvedChecks,
    generatedAt: now.toISOString(),
    platform,
    summary: {
      blockedCount,
      passedCount: resolvedChecks.filter((check) => check.status === 'passed').length,
      readyToRelease: blockedCount === 0 && reviewCount === 0,
      reviewCount,
    },
    tone: blockedCount > 0 ? 'red' : reviewCount > 0 ? 'yellow' : 'green',
  };
};

const trainingTemplates: Record<AdminRole, Array<Omit<TrainingStep, 'status'>>> = {
  accountant: [
    { detail: 'Revisar ventas, compras, gastos y caja sin tocar operacion.', evidenceLabel: 'Reporte revisado', id: 'accountant-reports', order: 1, practiceAction: 'Abrir reportes', targetTab: 'reports', title: 'Lectura financiera' },
    { detail: 'Validar diferencias y exportar evidencia.', evidenceLabel: 'Caja validada', id: 'accountant-cash', order: 2, practiceAction: 'Revisar caja', targetTab: 'finance', title: 'Caja y auditoria' },
  ],
  cashier: [
    { detail: 'Abrir turno, registrar cobros y confirmar pagos.', evidenceLabel: 'Cobro demo', id: 'cashier-payments', order: 1, practiceAction: 'Validar pago', targetTab: 'orders', title: 'Pagos seguros' },
    { detail: 'Cerrar caja con motivo si existe diferencia.', evidenceLabel: 'Cierre demo', id: 'cashier-close', order: 2, practiceAction: 'Cerrar caja', targetTab: 'finance', title: 'Cierre de caja' },
  ],
  courier: [
    { detail: 'Ver pedidos listos y confirmar entrega en orden.', evidenceLabel: 'Entrega demo', id: 'courier-delivery', order: 1, practiceAction: 'Entregar pedido', targetTab: 'orders', title: 'Ruta y entrega' },
    { detail: 'Reportar incidencia sin cambiar pagos.', evidenceLabel: 'Incidencia demo', id: 'courier-issue', order: 2, practiceAction: 'Reportar problema', targetTab: 'orders', title: 'Incidencias' },
  ],
  owner: [
    { detail: 'Revisar tablero, caja, riesgos y decisiones pendientes.', evidenceLabel: 'Decision registrada', id: 'owner-decisions', order: 1, practiceAction: 'Tomar decision', targetTab: 'dashboard', title: 'Decisiones diarias' },
    { detail: 'Cambiar rol usando simulador y auditoria.', evidenceLabel: 'Simulacion revisada', id: 'owner-team', order: 2, practiceAction: 'Simular rol', targetTab: 'team', title: 'Equipo y permisos' },
  ],
  seller: [
    { detail: 'Confirmar pedido, preparar cambio de estado y revisar stock.', evidenceLabel: 'Pedido demo', id: 'seller-orders', order: 1, practiceAction: 'Confirmar pedido', targetTab: 'orders', title: 'Pedidos' },
    { detail: 'Editar producto sin romper margen ni visibilidad.', evidenceLabel: 'Producto demo', id: 'seller-products', order: 2, practiceAction: 'Editar producto', targetTab: 'products', title: 'Catalogo seguro' },
  ],
};

export const buildTeamTrainingReport = ({
  completedStepIds = [],
  now = new Date(),
  role,
}: {
  completedStepIds?: string[];
  now?: Date;
  role: AdminRole;
}): TeamTrainingReport => {
  const completed = new Set(completedStepIds);
  const steps = trainingTemplates[role].map<TrainingStep>((step, index) => {
    const previousStepDone = index === 0 || completed.has(trainingTemplates[role][index - 1]?.id ?? '');
    const isDone = completed.has(step.id);

    return {
      ...step,
      status: isDone ? 'done' : previousStepDone ? 'todo' : 'locked',
    };
  });
  const completedCount = steps.filter((step) => step.status === 'done').length;

  return {
    generatedAt: now.toISOString(),
    role,
    roleLabel: roleLabels[role],
    steps,
    summary: {
      completedCount,
      lockedCount: steps.filter((step) => step.status === 'locked').length,
      progressRate: steps.length > 0 ? Math.round((completedCount / steps.length) * 100) / 100 : 0,
      stepCount: steps.length,
    },
  };
};

const sanitizeId = (value: string) => value.replace(/[^0-9a-zA-Z-]+/g, '-').replace(/-+/g, '-').toLowerCase();

const getSnapshotItems = (report: Record<string, unknown>) => {
  if (Array.isArray(report.issues)) {
    return report.issues;
  }

  if (Array.isArray(report.lines)) {
    return report.lines;
  }

  if (Array.isArray(report.cases)) {
    return report.cases;
  }

  if (Array.isArray(report.probes)) {
    return report.probes;
  }

  if (Array.isArray(report.checks)) {
    return report.checks;
  }

  if (Array.isArray(report.steps)) {
    return report.steps;
  }

  return [];
};

export const createAdminReliabilitySnapshot = ({
  id,
  kind,
  metadata = {},
  report,
  storeId,
}: {
  id?: string;
  kind: AdminReliabilitySnapshotKind;
  metadata?: Record<string, unknown>;
  report: Record<string, unknown> & { generatedAt?: string; summary?: Record<string, unknown> };
  storeId?: string;
}): AdminReliabilitySnapshot => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const generatedAt = report.generatedAt ?? new Date().toISOString();

  return {
    generatedAt,
    id: id ?? `admin-reliability-${kind}-${normalizedStoreId}-${sanitizeId(generatedAt).slice(0, 24)}`,
    items: getSnapshotItems(report),
    kind,
    metadata,
    storeId: normalizedStoreId,
    summary: report.summary ?? {},
  };
};
