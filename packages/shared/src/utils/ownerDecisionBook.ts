import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { PurchaseEntry } from './purchasePlanning';

export type OwnerDecisionType =
  | 'backup_restore'
  | 'cash_difference'
  | 'exception'
  | 'large_purchase'
  | 'price_change'
  | 'promotion_approval'
  | 'role_change'
  | 'stock_adjustment';

export type OwnerDecisionOutcome = 'negative' | 'pending' | 'successful' | 'watching';

export type OwnerDecisionLine = {
  createdAt: string;
  decisionType: OwnerDecisionType;
  entityId: string;
  expectedImpact: string;
  financialImpact: number;
  id: string;
  outcomeDetail: string;
  outcomeStatus: OwnerDecisionOutcome;
  reason: string;
  responsible: string;
  title: string;
};

export type OwnerDecisionBookReport = {
  decisions: OwnerDecisionLine[];
  generatedAt: string;
  summary: {
    decisionCount: number;
    financialImpact: number;
    pendingCount: number;
    promotionDecisionCount: number;
    riskDecisionCount: number;
    watchingCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const getDecisionTypeFromAudit = (event: AuditEvent): OwnerDecisionType | null => {
  const text = normalizeText(`${event.action} ${event.entityType} ${event.detail}`);

  if (event.entityType === 'promotion' || text.includes('promo') || text.includes('campana')) {
    return 'promotion_approval';
  }

  if (event.entityType === 'admin_user' || text.includes('role') || text.includes('rol') || text.includes('usuario')) {
    return 'role_change';
  }

  if (event.entityType === 'product' && (text.includes('precio') || text.includes('price'))) {
    return 'price_change';
  }

  if (event.entityType === 'stock' || text.includes('stock')) {
    return 'stock_adjustment';
  }

  if (text.includes('restore') || text.includes('restaur')) {
    return 'backup_restore';
  }

  if (event.riskLevel === 'high' || text.includes('approval') || text.includes('aprob')) {
    return 'exception';
  }

  return null;
};

const getExpectedImpact = (decisionType: OwnerDecisionType) => {
  const impacts: Record<OwnerDecisionType, string> = {
    backup_restore: 'Recuperar operacion sin perder datos criticos.',
    cash_difference: 'Cerrar caja con motivo claro y menor exposicion.',
    exception: 'Controlar una excepcion sensible con trazabilidad.',
    large_purchase: 'Asegurar mercaderia sin comprometer caja.',
    price_change: 'Proteger margen y ventas despues del cambio.',
    promotion_approval: 'Generar demanda sin romper margen ni stock.',
    role_change: 'Alinear permisos con responsabilidad real.',
    stock_adjustment: 'Corregir inventario con causa documentada.',
  };

  return impacts[decisionType];
};

const getOutcomeStatus = ({
  createdAt,
  decisionType,
  financialImpact,
  now,
}: {
  createdAt: string;
  decisionType: OwnerDecisionType;
  financialImpact: number;
  now: Date;
}): OwnerDecisionOutcome => {
  const ageHours = Math.max(0, Math.floor((now.getTime() - (Date.parse(createdAt) || now.getTime())) / 3600000));

  if ((decisionType === 'cash_difference' || decisionType === 'stock_adjustment') && financialImpact > 0) {
    return 'watching';
  }

  if (ageHours < 24) {
    return 'pending';
  }

  return 'successful';
};

const createDecision = ({
  createdAt,
  decisionType,
  entityId,
  financialImpact = 0,
  id,
  now,
  reason,
  responsible,
  title,
}: {
  createdAt: string;
  decisionType: OwnerDecisionType;
  entityId: string;
  financialImpact?: number;
  id: string;
  now: Date;
  reason: string;
  responsible: string;
  title: string;
}): OwnerDecisionLine => {
  const outcomeStatus = getOutcomeStatus({ createdAt, decisionType, financialImpact, now });

  return {
    createdAt,
    decisionType,
    entityId,
    expectedImpact: getExpectedImpact(decisionType),
    financialImpact: roundMoney(financialImpact),
    id,
    outcomeDetail:
      outcomeStatus === 'pending'
        ? 'Pendiente de medir resultado posterior.'
        : outcomeStatus === 'watching'
          ? 'Requiere seguimiento por impacto operativo o financiero.'
          : 'Sin alerta posterior detectada.',
    outcomeStatus,
    reason,
    responsible,
    title,
  };
};

export const buildOwnerDecisionBookReport = ({
  auditEvents,
  cashClosures,
  now = new Date(),
  purchases,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  now?: Date;
  purchases: PurchaseEntry[];
  stockMovements: StockMovement[];
}): OwnerDecisionBookReport => {
  const decisions: OwnerDecisionLine[] = [];

  auditEvents.forEach((event) => {
    const decisionType = getDecisionTypeFromAudit(event);

    if (!decisionType) {
      return;
    }

    decisions.push(createDecision({
      createdAt: event.createdAt,
      decisionType,
      entityId: event.entityId,
      id: `audit-${event.id}`,
      now,
      reason: event.detail,
      responsible: event.actorEmail,
      title: event.action.replace(/_/g, ' '),
    }));
  });

  purchases
    .filter((purchase) => purchase.quantity * purchase.unitCost >= 300 || purchase.approvalStatus === 'approved')
    .forEach((purchase) => {
      decisions.push(createDecision({
        createdAt: purchase.approvedAt ?? purchase.createdAt,
        decisionType: 'large_purchase',
        entityId: purchase.id,
        financialImpact: purchase.quantity * purchase.unitCost,
        id: `purchase-${purchase.id}`,
        now,
        reason: purchase.note ?? `Compra grande a ${purchase.supplierName}.`,
        responsible: purchase.approvedBy ?? 'owner',
        title: `${purchase.productName} x${purchase.quantity}`,
      }));
    });

  cashClosures
    .filter((closure) => Math.abs(closure.difference) >= 0.01)
    .forEach((closure) => {
      decisions.push(createDecision({
        createdAt: closure.closedAt,
        decisionType: 'cash_difference',
        entityId: closure.id,
        financialImpact: Math.abs(closure.difference),
        id: `cash-${closure.id}`,
        now,
        reason: closure.differenceReason || closure.notes || 'Cierre con diferencia registrada.',
        responsible: closure.closedBy ?? 'cashier',
        title: `Caja ${closure.businessDate}`,
      }));
    });

  stockMovements
    .filter((movement) => movement.type === 'adjustment' || movement.reason.match(/merma|perd|robo|venc/i))
    .forEach((movement) => {
      decisions.push(createDecision({
        createdAt: movement.createdAt,
        decisionType: 'stock_adjustment',
        entityId: movement.id,
        financialImpact: Math.abs(movement.quantity),
        id: `stock-${movement.id}`,
        now,
        reason: movement.reason,
        responsible: 'inventory',
        title: `${movement.productName} ${movement.quantity > 0 ? '+' : ''}${movement.quantity}`,
      }));
    });

  const sortedDecisions = decisions
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt) || first.id.localeCompare(second.id))
    .slice(0, 80);

  return {
    decisions: sortedDecisions,
    generatedAt: now.toISOString(),
    summary: {
      decisionCount: sortedDecisions.length,
      financialImpact: roundMoney(sortedDecisions.reduce((total, decision) => total + decision.financialImpact, 0)),
      pendingCount: sortedDecisions.filter((decision) => decision.outcomeStatus === 'pending').length,
      promotionDecisionCount: sortedDecisions.filter((decision) => decision.decisionType === 'promotion_approval').length,
      riskDecisionCount: sortedDecisions.filter((decision) =>
        decision.decisionType === 'cash_difference' ||
        decision.decisionType === 'backup_restore' ||
        decision.decisionType === 'exception' ||
        decision.decisionType === 'role_change',
      ).length,
      watchingCount: sortedDecisions.filter((decision) => decision.outcomeStatus === 'watching').length,
    },
  };
};
