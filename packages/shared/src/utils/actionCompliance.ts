import type { AdminRole } from '../services/adminAuthService';
import type { AdminOrder } from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { OutboxEntry } from './outbox';
import type { PurchaseEntry } from './purchasePlanning';
import {
  adminPermissionLabels,
  canRolePerform,
  type AdminPermission,
} from './adminPermissions';
import { ALL_STORES_SCOPE_ID, normalizeStoreId } from './multiStore';

export type ActionComplianceStatus = 'blocked' | 'compliant' | 'needs_review';
export type ActionComplianceRisk = 'high' | 'low' | 'medium';
export type SensitiveActionKey =
  | 'cash_close'
  | 'cancel_order'
  | 'payment_status'
  | 'price_change'
  | 'purchase_overprice'
  | 'stock_adjustment'
  | 'team_role';

export type ActionComplianceLine = {
  action: SensitiveActionKey;
  approvalPresent: boolean;
  approvalRequired: boolean;
  auditGenerated: boolean;
  detail: string;
  entityId?: string;
  executedLocal: boolean;
  id: string;
  label: string;
  limitRespected: boolean;
  permission: AdminPermission;
  permissionLabel: string;
  reasonWritten: boolean;
  recommendation: string;
  risk: ActionComplianceRisk;
  roleCompliant: boolean;
  rpcCompliant: boolean;
  status: ActionComplianceStatus;
  storeCompliant: boolean;
};

export type ActionComplianceReport = {
  generatedAt: string;
  lines: ActionComplianceLine[];
  summary: {
    auditedCount: number;
    blockedCount: number;
    compliantCount: number;
    localExecutionCount: number;
    missingApprovalCount: number;
    missingReasonCount: number;
    needsReviewCount: number;
    roleViolationCount: number;
    totalActions: number;
  };
};

type SensitiveActionDefinition = {
  action: SensitiveActionKey;
  label: string;
  limitLabel: string;
  permission: AdminPermission;
  recommendation: string;
  requiresApproval: boolean;
  requiresReason: boolean;
};

const definitions: SensitiveActionDefinition[] = [
  {
    action: 'cancel_order',
    label: 'Cancelar pedido',
    limitLabel: 'Solo antes de entrega y con motivo operativo.',
    permission: 'orders.cancel',
    recommendation: 'Validar permiso, motivo y auditoria antes de confirmar anulaciones.',
    requiresApproval: true,
    requiresReason: true,
  },
  {
    action: 'payment_status',
    label: 'Cambiar estado de pago',
    limitLabel: 'No liberar entrega con comprobante observado.',
    permission: 'orders.payment.write',
    recommendation: 'Cruzar comprobante, operacion y auditoria de pago.',
    requiresApproval: false,
    requiresReason: true,
  },
  {
    action: 'stock_adjustment',
    label: 'Ajustar stock',
    limitLabel: 'Ajustes grandes requieren evidencia de conteo.',
    permission: 'product.stock.write',
    recommendation: 'Exigir motivo, conteo fisico y RPC de ajuste de stock.',
    requiresApproval: true,
    requiresReason: true,
  },
  {
    action: 'price_change',
    label: 'Cambiar precio',
    limitLabel: 'Cambios fuertes requieren aprobacion del dueno.',
    permission: 'product.price.write',
    recommendation: 'Validar margen, motivo y auditoria antes de publicar precio.',
    requiresApproval: true,
    requiresReason: true,
  },
  {
    action: 'cash_close',
    label: 'Cerrar caja',
    limitLabel: 'Diferencias de caja requieren motivo y confirmacion.',
    permission: 'cash.manage',
    recommendation: 'Cerrar por RPC auditado y registrar motivo si hay diferencia.',
    requiresApproval: true,
    requiresReason: true,
  },
  {
    action: 'team_role',
    label: 'Cambiar rol o acceso',
    limitLabel: 'Solo dueno y siempre auditado.',
    permission: 'team.manage',
    recommendation: 'Confirmar aprobacion del dueno y sucursal asignada.',
    requiresApproval: true,
    requiresReason: true,
  },
  {
    action: 'purchase_overprice',
    label: 'Compra con sobreprecio',
    limitLabel: 'Sobreprecio contra costo anterior requiere aprobacion.',
    permission: 'purchases.manage',
    recommendation: 'Comparar proveedor alternativo y retener pago si hay diferencia.',
    requiresApproval: true,
    requiresReason: true,
  },
];

const riskRank: Record<ActionComplianceRisk, number> = { high: 0, medium: 1, low: 2 };

const getAuditStoreId = (event: AuditEvent) => {
  const storeId = event.metadata?.storeId;
  const snakeStoreId = event.metadata?.store_id;

  if (typeof storeId === 'string') {
    return normalizeStoreId(storeId);
  }

  if (typeof snakeStoreId === 'string') {
    return normalizeStoreId(snakeStoreId);
  }

  return undefined;
};

const includesAny = (value: string, terms: string[]) => {
  const normalized = value.toLowerCase();

  return terms.some((term) => normalized.includes(term));
};

const getAuditEventsForAction = (action: SensitiveActionKey, auditEvents: AuditEvent[]) => {
  const terms: Record<SensitiveActionKey, string[]> = {
    cash_close: ['cash', 'caja', 'close_cash_day'],
    cancel_order: ['cancel', 'anul', 'cancelled'],
    payment_status: ['payment', 'pago'],
    price_change: ['price', 'precio'],
    purchase_overprice: ['purchase', 'compra', 'proveedor'],
    stock_adjustment: ['stock', 'ajuste', 'conteo'],
    team_role: ['role', 'rol', 'admin_user', 'permiso'],
  };

  return auditEvents.filter((event) =>
    includesAny(`${event.action} ${event.detail} ${event.entityType}`, terms[action]),
  );
};

const getLocalOutboxEntries = (action: SensitiveActionKey, outboxEntries: OutboxEntry[]) => {
  const actionTypes: Partial<Record<SensitiveActionKey, OutboxEntry['actionType'][]>> = {
    cash_close: ['admin_cash_close'],
    cancel_order: ['admin_order_status_change'],
    payment_status: ['admin_payment_status_change'],
    price_change: ['admin_product_patch'],
    purchase_overprice: ['admin_purchase_entry'],
    stock_adjustment: ['admin_stock_adjustment'],
  };

  return outboxEntries.filter((entry) =>
    (actionTypes[action] ?? []).includes(entry.actionType) &&
    ['conflict', 'failed', 'queued', 'syncing'].includes(entry.status),
  );
};

const hasApproval = (events: AuditEvent[]) =>
  events.some((event) => event.riskLevel === 'high' || /aprobad|approved|confirm|dueno|owner/i.test(`${event.action} ${event.detail}`));

const hasReason = (events: AuditEvent[], fallbackText = '') =>
  fallbackText.trim().length >= 8 ||
  events.some((event) => /motivo|reason|porque|diferencia|conteo|aprob/i.test(`${event.detail} ${JSON.stringify(event.metadata ?? {})}`));

const getStoreCompliant = (events: AuditEvent[], currentStoreId: string) => {
  const scopedEvents = events
    .map(getAuditStoreId)
    .filter((storeId): storeId is string => Boolean(storeId));

  return scopedEvents.length === 0 || currentStoreId === ALL_STORES_SCOPE_ID || scopedEvents.some((storeId) => storeId === currentStoreId);
};

const getLimitRespected = ({
  action,
  cashClosures,
  orders,
  purchases,
  stockMovements,
}: {
  action: SensitiveActionKey;
  cashClosures: CashClosure[];
  orders: AdminOrder[];
  purchases: PurchaseEntry[];
  stockMovements: StockMovement[];
}) => {
  if (action === 'stock_adjustment') {
    const largestAdjustment = Math.max(0, ...stockMovements.map((movement) => Math.abs(movement.quantity)));

    return largestAdjustment <= 20;
  }

  if (action === 'cash_close') {
    return cashClosures.every((closure) => Math.abs(closure.difference) < 20 || Boolean(closure.differenceReason?.trim()));
  }

  if (action === 'cancel_order') {
    return orders.every((order) => order.status !== 'cancelled' || order.total < 300);
  }

  if (action === 'purchase_overprice') {
    return purchases.every((purchase) => {
      const previousCost = purchase.previousUnitCost ?? purchase.unitCost;

      return previousCost <= 0 || purchase.unitCost <= previousCost * 1.25;
    });
  }

  return true;
};

const getFallbackReasonText = ({
  action,
  cashClosures,
  stockMovements,
}: {
  action: SensitiveActionKey;
  cashClosures: CashClosure[];
  stockMovements: StockMovement[];
}) => {
  if (action === 'cash_close') {
    return cashClosures.map((closure) => closure.differenceReason ?? closure.notes).join(' ');
  }

  if (action === 'stock_adjustment') {
    return stockMovements.map((movement) => movement.reason).join(' ');
  }

  return '';
};

const getLineStatus = ({
  approvalPresent,
  approvalRequired,
  auditGenerated,
  limitRespected,
  reasonWritten,
  roleCompliant,
  rpcCompliant,
  storeCompliant,
}: Pick<ActionComplianceLine, 'approvalPresent' | 'approvalRequired' | 'auditGenerated' | 'limitRespected' | 'reasonWritten' | 'roleCompliant' | 'rpcCompliant' | 'storeCompliant'>): ActionComplianceStatus => {
  if (!roleCompliant || !storeCompliant || !limitRespected) {
    return 'blocked';
  }

  if (!auditGenerated || !rpcCompliant || !reasonWritten || (approvalRequired && !approvalPresent)) {
    return 'needs_review';
  }

  return 'compliant';
};

const getRisk = (status: ActionComplianceStatus, approvalRequired: boolean): ActionComplianceRisk => {
  if (status === 'blocked') {
    return 'high';
  }

  if (status === 'needs_review' || approvalRequired) {
    return 'medium';
  }

  return 'low';
};

const buildLine = ({
  auditEvents,
  cashClosures,
  currentRole,
  currentStoreId,
  definition,
  orders,
  outboxEntries,
  purchases,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  currentRole: AdminRole;
  currentStoreId: string;
  definition: SensitiveActionDefinition;
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  purchases: PurchaseEntry[];
  stockMovements: StockMovement[];
}): ActionComplianceLine => {
  const actionAuditEvents = getAuditEventsForAction(definition.action, auditEvents);
  const localEntries = getLocalOutboxEntries(definition.action, outboxEntries);
  const roleCompliant = canRolePerform(currentRole, definition.permission);
  const storeCompliant = getStoreCompliant(actionAuditEvents, currentStoreId);
  const auditGenerated = actionAuditEvents.length > 0;
  const reasonWritten = !definition.requiresReason || hasReason(
    actionAuditEvents,
    getFallbackReasonText({ action: definition.action, cashClosures, stockMovements }),
  );
  const approvalPresent = !definition.requiresApproval || hasApproval(actionAuditEvents);
  const limitRespected = getLimitRespected({
    action: definition.action,
    cashClosures,
    orders,
    purchases,
    stockMovements,
  });
  const executedLocal = localEntries.length > 0;
  const rpcCompliant = !executedLocal;
  const status = getLineStatus({
    approvalPresent,
    approvalRequired: definition.requiresApproval,
    auditGenerated,
    limitRespected,
    reasonWritten,
    roleCompliant,
    rpcCompliant,
    storeCompliant,
  });
  const risk = getRisk(status, definition.requiresApproval);

  return {
    action: definition.action,
    approvalPresent,
    approvalRequired: definition.requiresApproval,
    auditGenerated,
    detail: `${definition.limitLabel} ${executedLocal ? `${localEntries.length} accion(es) quedaron locales o pendientes.` : 'Sin cola local pendiente.'}`,
    entityId: actionAuditEvents[0]?.entityId ?? localEntries[0]?.entityId,
    executedLocal,
    id: `action-compliance-${definition.action}`,
    label: definition.label,
    limitRespected,
    permission: definition.permission,
    permissionLabel: adminPermissionLabels[definition.permission],
    reasonWritten,
    recommendation: definition.recommendation,
    risk,
    roleCompliant,
    rpcCompliant,
    status,
    storeCompliant,
  };
};

export const buildActionComplianceReport = ({
  auditEvents = [],
  cashClosures = [],
  currentRole,
  currentStoreId = 'all',
  now = new Date(),
  orders = [],
  outboxEntries = [],
  purchases = [],
  stockMovements = [],
}: {
  auditEvents?: AuditEvent[];
  cashClosures?: CashClosure[];
  currentRole: AdminRole;
  currentStoreId?: string;
  now?: Date;
  orders?: AdminOrder[];
  outboxEntries?: OutboxEntry[];
  purchases?: PurchaseEntry[];
  stockMovements?: StockMovement[];
}): ActionComplianceReport => {
  const normalizedStoreId = normalizeStoreId(currentStoreId);
  const lines = definitions
    .map((definition) => buildLine({
      auditEvents,
      cashClosures,
      currentRole,
      currentStoreId: normalizedStoreId,
      definition,
      orders,
      outboxEntries,
      purchases,
      stockMovements,
    }))
    .sort((first, second) =>
      riskRank[first.risk] - riskRank[second.risk] ||
      first.status.localeCompare(second.status) ||
      first.label.localeCompare(second.label),
    );

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      auditedCount: lines.filter((line) => line.auditGenerated).length,
      blockedCount: lines.filter((line) => line.status === 'blocked').length,
      compliantCount: lines.filter((line) => line.status === 'compliant').length,
      localExecutionCount: lines.filter((line) => line.executedLocal).length,
      missingApprovalCount: lines.filter((line) => line.approvalRequired && !line.approvalPresent).length,
      missingReasonCount: lines.filter((line) => !line.reasonWritten).length,
      needsReviewCount: lines.filter((line) => line.status === 'needs_review').length,
      roleViolationCount: lines.filter((line) => !line.roleCompliant).length,
      totalActions: lines.length,
    },
  };
};
