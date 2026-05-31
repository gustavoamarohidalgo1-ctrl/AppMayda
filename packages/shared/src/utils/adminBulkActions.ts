import {
  isStrongConfirmationMatch,
} from './adminOperationalSecurity';

export type AdminBulkActionType =
  | 'adjust_stock'
  | 'archive_products'
  | 'change_product_category'
  | 'export_orders'
  | 'reassign_courier';

export type AdminBulkEntityType = 'order' | 'product';
export type AdminBulkActionRisk = 'high' | 'low' | 'medium';

export type AdminBulkActionPreview = {
  actionType: AdminBulkActionType;
  affectedEntityIds: string[];
  blockedReason?: string;
  confirmationPhrase?: string;
  confirmationRequired: boolean;
  entityCount: number;
  entityType: AdminBulkEntityType;
  estimatedUndoExpiresAt?: string;
  id: string;
  risk: AdminBulkActionRisk;
  summary: string;
};

export type AdminUndoActionStatus = 'applied' | 'available' | 'cancelled' | 'expired';

export type AdminUndoAction = {
  actionType: string;
  actorEmail?: string;
  createdAt: string;
  entityId: string;
  entityType: string;
  expiresAt: string;
  id: string;
  payload?: unknown;
  rollbackPayload: unknown;
  status: AdminUndoActionStatus;
};

const bulkActionLabels: Record<AdminBulkActionType, string> = {
  adjust_stock: 'Ajustar stock',
  archive_products: 'Archivar productos',
  change_product_category: 'Cambiar categoria',
  export_orders: 'Exportar pedidos',
  reassign_courier: 'Reasignar repartidor',
};

const bulkActionRisk: Record<AdminBulkActionType, AdminBulkActionRisk> = {
  adjust_stock: 'high',
  archive_products: 'high',
  change_product_category: 'medium',
  export_orders: 'low',
  reassign_courier: 'medium',
};

const getConfirmationPhrase = (actionType: AdminBulkActionType, entityCount: number) => {
  if (actionType === 'archive_products') {
    return `ARCHIVAR ${entityCount} PRODUCTOS`;
  }

  if (actionType === 'adjust_stock') {
    return `AJUSTAR STOCK ${entityCount}`;
  }

  if (actionType === 'reassign_courier') {
    return `REASIGNAR ${entityCount} PEDIDOS`;
  }

  if (actionType === 'change_product_category') {
    return `CAMBIAR CATEGORIA ${entityCount}`;
  }

  return undefined;
};

const createActionId = (actionType: AdminBulkActionType, now: Date) =>
  `bulk-${actionType}-${now.getTime().toString(36)}`;

export const buildAdminBulkActionPreview = ({
  actionType,
  entityIds,
  entityType,
  now = new Date(),
  undoWindowMinutes = 5,
}: {
  actionType: AdminBulkActionType;
  entityIds: string[];
  entityType: AdminBulkEntityType;
  now?: Date;
  undoWindowMinutes?: number;
}): AdminBulkActionPreview => {
  const affectedEntityIds = [...new Set(entityIds.filter((entityId) => entityId.trim().length > 0))];
  const entityCount = affectedEntityIds.length;
  const risk = bulkActionRisk[actionType];
  const confirmationRequired = risk === 'high' || entityCount >= 10;
  const canUndo = actionType !== 'export_orders';

  return {
    actionType,
    affectedEntityIds,
    blockedReason: entityCount === 0 ? 'Selecciona al menos una entidad.' : undefined,
    confirmationPhrase: confirmationRequired ? getConfirmationPhrase(actionType, entityCount) : undefined,
    confirmationRequired,
    entityCount,
    entityType,
    estimatedUndoExpiresAt: canUndo ? new Date(now.getTime() + undoWindowMinutes * 60000).toISOString() : undefined,
    id: createActionId(actionType, now),
    risk,
    summary: `${bulkActionLabels[actionType]}: ${entityCount} ${entityType === 'product' ? 'producto(s)' : 'pedido(s)'}.`,
  };
};

export const isAdminBulkActionConfirmationValid = (
  preview: AdminBulkActionPreview,
  input: string,
) => !preview.confirmationRequired || !!preview.confirmationPhrase && isStrongConfirmationMatch(input, preview.confirmationPhrase);

export const createAdminUndoAction = ({
  actionType,
  actorEmail,
  entityId,
  entityType,
  now = new Date(),
  payload,
  rollbackPayload,
  windowMinutes = 5,
}: {
  actionType: string;
  actorEmail?: string;
  entityId: string;
  entityType: string;
  now?: Date;
  payload?: unknown;
  rollbackPayload: unknown;
  windowMinutes?: number;
}): AdminUndoAction => ({
  actionType,
  actorEmail,
  createdAt: now.toISOString(),
  entityId,
  entityType,
  expiresAt: new Date(now.getTime() + Math.max(1, windowMinutes) * 60000).toISOString(),
  id: `undo-${actionType}-${entityType}-${entityId}-${now.getTime().toString(36)}`,
  payload,
  rollbackPayload,
  status: 'available',
});

export const isAdminUndoActionAvailable = (action: AdminUndoAction, now = new Date()) =>
  action.status === 'available' && Date.parse(action.expiresAt) > now.getTime();

export const refreshAdminUndoActionStatus = (
  action: AdminUndoAction,
  now = new Date(),
): AdminUndoAction =>
  action.status === 'available' && !isAdminUndoActionAvailable(action, now)
    ? { ...action, status: 'expired' }
    : action;

export const applyAdminUndoAction = (
  action: AdminUndoAction,
  now = new Date(),
): AdminUndoAction => {
  if (!isAdminUndoActionAvailable(action, now)) {
    return refreshAdminUndoActionStatus(action, now);
  }

  return {
    ...action,
    status: 'applied',
  };
};
