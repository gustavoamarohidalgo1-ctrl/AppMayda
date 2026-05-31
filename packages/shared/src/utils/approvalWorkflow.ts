import type { AuditEvent } from '../services/auditService';

export const LARGE_PRICE_CHANGE_APPROVAL_RATE = 0.15;
export const LARGE_STOCK_ADJUSTMENT_APPROVAL_QUANTITY = 25;
export const LARGE_STOCK_ADJUSTMENT_APPROVAL_RATE = 0.5;
export const CASH_DIFFERENCE_APPROVAL_THRESHOLD = 0.01;
export const CRITICAL_APPROVAL_MIN_REASON_LENGTH = 12;

export type CriticalApprovalAction =
  | 'admin_role_change'
  | 'backup_restore'
  | 'cash_adjustment'
  | 'cash_close_difference'
  | 'discount_large'
  | 'feature_flag_change'
  | 'order_cancel'
  | 'permission_override'
  | 'price_change_large'
  | 'product_archive'
  | 'refund_payment'
  | 'store_transfer'
  | 'stock_adjustment_large';

export type CriticalApprovalRequirement = {
  action: CriticalApprovalAction;
  detail: string;
  message: string;
  minimumReasonLength: number;
  requiresOwner: boolean;
  requiresReason: boolean;
  requiresStrongConfirmation: boolean;
  riskLevel: AuditEvent['riskLevel'];
  title: string;
};

export type CriticalApprovalRequestStatus = 'approved' | 'blocked' | 'pending_owner' | 'rejected';

export type CriticalApprovalRequest = {
  approvedAt?: string;
  approvedBy?: string;
  createdAt: string;
  evidence?: Record<string, boolean | number | string | null>;
  id: string;
  reason: string;
  requestedBy: string;
  requestedRole: string;
  requirement: CriticalApprovalRequirement;
  rejectedAt?: string;
  rejectedBy?: string;
  status: CriticalApprovalRequestStatus;
  targetId: string;
};

export const getRelativeChangeRate = (previousValue: number, nextValue: number) => {
  if (!Number.isFinite(previousValue) || !Number.isFinite(nextValue) || previousValue <= 0) {
    return 0;
  }

  return Math.abs(nextValue - previousValue) / previousValue;
};

export const shouldRequireLargePriceChangeApproval = (
  previousPrice: number,
  nextPrice: number,
  threshold = LARGE_PRICE_CHANGE_APPROVAL_RATE,
) => getRelativeChangeRate(previousPrice, nextPrice) >= threshold;

export const shouldRequireCashDifferenceApproval = (
  difference: number,
  threshold = CASH_DIFFERENCE_APPROVAL_THRESHOLD,
) => Math.abs(difference) >= threshold;

export const shouldRequireLargeStockAdjustmentApproval = (
  previousStock: number,
  nextStock: number,
  {
    quantityThreshold = LARGE_STOCK_ADJUSTMENT_APPROVAL_QUANTITY,
    rateThreshold = LARGE_STOCK_ADJUSTMENT_APPROVAL_RATE,
  } = {},
) => {
  const quantityDelta = Math.abs(nextStock - previousStock);

  if (quantityDelta >= quantityThreshold) {
    return true;
  }

  return quantityDelta >= 10 && getRelativeChangeRate(previousStock, nextStock) >= rateThreshold;
};

export const shouldRequireLargeDiscountApproval = ({
  discountAmount,
  discountRate,
  subtotal,
  amountThreshold = 20,
  rateThreshold = 0.12,
}: {
  amountThreshold?: number;
  discountAmount?: number;
  discountRate?: number;
  rateThreshold?: number;
  subtotal?: number;
}) => {
  const rate = discountRate ?? (subtotal && subtotal > 0 && discountAmount ? discountAmount / subtotal : 0);

  return Math.max(0, discountAmount ?? 0) >= amountThreshold || rate >= rateThreshold;
};

export const validateCriticalApprovalReason = (
  reason: string,
  minimumLength = CRITICAL_APPROVAL_MIN_REASON_LENGTH,
) => reason.trim().length >= minimumLength;

const createRequirement = (
  requirement: Omit<CriticalApprovalRequirement, 'minimumReasonLength' | 'requiresReason'> &
    Partial<Pick<CriticalApprovalRequirement, 'minimumReasonLength' | 'requiresReason'>>,
): CriticalApprovalRequirement => ({
  minimumReasonLength: CRITICAL_APPROVAL_MIN_REASON_LENGTH,
  requiresReason: true,
  ...requirement,
});

export const buildCriticalApprovalRequirement = ({
  action,
  amount,
  currentLabel,
  difference,
  nextLabel,
  targetLabel,
}: {
  action: CriticalApprovalAction;
  amount?: number;
  currentLabel?: string;
  difference?: number;
  nextLabel?: string;
  targetLabel: string;
}): CriticalApprovalRequirement => {
  if (action === 'cash_close_difference') {
    return createRequirement({
      action,
      detail: `${targetLabel}: diferencia ${difference ?? 0}`,
      message: 'El cierre tiene diferencia de caja. Requiere aprobacion del dueno, confirmacion fuerte y motivo registrado para auditoria.',
      requiresOwner: true,
      requiresStrongConfirmation: shouldRequireCashDifferenceApproval(difference ?? 0),
      riskLevel: 'high',
      title: 'Aprobar cierre con diferencia',
    });
  }

  if (action === 'price_change_large') {
    return createRequirement({
      action,
      detail: `${targetLabel}: ${currentLabel ?? 'precio actual'} -> ${nextLabel ?? 'precio nuevo'}`,
      message: 'El cambio de precio supera el umbral operativo. Requiere aprobacion del dueno, motivo y auditoria critica.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar cambio grande de precio',
    });
  }

  if (action === 'stock_adjustment_large') {
    return createRequirement({
      action,
      detail: `${targetLabel}: ${currentLabel ?? 'stock actual'} -> ${nextLabel ?? 'stock nuevo'}`,
      message: 'El ajuste de stock es grande y puede afectar disponibilidad, caja y reposicion. Requiere motivo operativo.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar ajuste grande de stock',
    });
  }

  if (action === 'refund_payment') {
    return createRequirement({
      action,
      detail: `${targetLabel}: reembolso ${amount ?? 0}`,
      message: 'Un reembolso afecta caja, conciliacion y reportes. Debe aprobarlo el dueno.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar reembolso',
    });
  }

  if (action === 'order_cancel') {
    return createRequirement({
      action,
      detail: targetLabel,
      message: 'Cancelar un pedido afecta stock, ventas, cliente y reportes. Requiere motivo visible para soporte.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar cancelacion de pedido',
    });
  }

  if (action === 'admin_role_change') {
    return createRequirement({
      action,
      detail: `${targetLabel}: ${currentLabel ?? 'rol actual'} -> ${nextLabel ?? 'rol nuevo'}`,
      message: 'El cambio de rol modifica permisos del panel y queda en auditoria critica.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar cambio de rol',
    });
  }

  if (action === 'discount_large') {
    return createRequirement({
      action,
      detail: `${targetLabel}: descuento ${amount ?? 0}`,
      message: 'El descuento puede romper margen o esconder perdida. Requiere aprobacion del dueno y motivo comercial.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar descuento alto',
    });
  }

  if (action === 'cash_adjustment') {
    return createRequirement({
      action,
      detail: `${targetLabel}: ajuste ${difference ?? amount ?? 0}`,
      message: 'El ajuste modifica caja operativa y debe quedar aprobado antes de cerrar reportes.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar ajuste de caja',
    });
  }

  if (action === 'permission_override') {
    return createRequirement({
      action,
      detail: `${targetLabel}: ${currentLabel ?? 'permiso actual'} -> ${nextLabel ?? 'permiso nuevo'}`,
      message: 'Cambiar permisos por usuario altera seguridad fina. Requiere aprobacion y auditoria critica.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar permiso granular',
    });
  }

  if (action === 'feature_flag_change') {
    return createRequirement({
      action,
      detail: `${targetLabel}: ${currentLabel ?? 'estado actual'} -> ${nextLabel ?? 'estado nuevo'}`,
      message: 'Cambiar un feature flag puede activar funcionalidad sensible para roles, tiendas o usuarios.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar feature flag',
    });
  }

  if (action === 'store_transfer') {
    return createRequirement({
      action,
      detail: `${targetLabel}: transferencia ${amount ?? 0}`,
      message: 'Transferir stock entre tiendas afecta disponibilidad local y requiere trazabilidad.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar transferencia',
    });
  }

  if (action === 'backup_restore') {
    return createRequirement({
      action,
      detail: targetLabel,
      message: 'Restaurar datos puede reemplazar informacion operativa. Debe aprobarlo el dueno con motivo de recuperacion.',
      requiresOwner: true,
      requiresStrongConfirmation: true,
      riskLevel: 'high',
      title: 'Aprobar restauracion',
    });
  }

  return createRequirement({
    action,
    detail: targetLabel,
    message: 'Archivar un producto lo oculta del catalogo publico sin borrar ventas, inventario ni auditoria historica. Requiere doble validacion y deja huella critica.',
    requiresOwner: true,
    requiresStrongConfirmation: true,
    riskLevel: 'high',
    title: 'Aprobar archivado de producto',
  });
};

export const createCriticalApprovalRequest = ({
  createdAt = new Date().toISOString(),
  evidence,
  reason,
  requestedBy,
  requestedRole,
  requirement,
  targetId,
}: {
  createdAt?: string;
  evidence?: CriticalApprovalRequest['evidence'];
  reason: string;
  requestedBy: string;
  requestedRole: string;
  requirement: CriticalApprovalRequirement;
  targetId: string;
}): CriticalApprovalRequest => {
  const reasonIsValid = !requirement.requiresReason ||
    validateCriticalApprovalReason(reason, requirement.minimumReasonLength);

  return {
    createdAt,
    evidence,
    id: `approval-${requirement.action}-${targetId}-${Date.parse(createdAt) || Date.now()}`,
    reason: reason.trim(),
    requestedBy,
    requestedRole,
    requirement,
    status: reasonIsValid ? 'pending_owner' : 'blocked',
    targetId,
  };
};

export const approveCriticalApprovalRequest = ({
  approvedAt = new Date().toISOString(),
  approvedBy,
  request,
}: {
  approvedAt?: string;
  approvedBy: string;
  request: CriticalApprovalRequest;
}): CriticalApprovalRequest => {
  if (
    request.status === 'blocked' ||
    (request.requirement.requiresReason &&
      !validateCriticalApprovalReason(request.reason, request.requirement.minimumReasonLength))
  ) {
    return {
      ...request,
      status: 'blocked',
    };
  }

  return {
    ...request,
    approvedAt,
    approvedBy,
    status: 'approved',
  };
};

export const rejectCriticalApprovalRequest = ({
  rejectedAt = new Date().toISOString(),
  rejectedBy,
  request,
}: {
  rejectedAt?: string;
  rejectedBy: string;
  request: CriticalApprovalRequest;
}): CriticalApprovalRequest => ({
  ...request,
  rejectedAt,
  rejectedBy,
  status: 'rejected',
});
