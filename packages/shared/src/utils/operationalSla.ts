import type { AdminOrder } from '../services/adminOrderService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { CashClosure } from '../services/cashCloseService';
import type { PurchaseEntry } from './purchasePlanning';
import { getAdminOrderAgeMinutes } from './adminPerformance';
import type { OrderClaim } from './orderClaims';
import { getOrderClaimSlaHours } from './orderClaims';
import type { OrderPreparationRecord } from './orderPreparationQuality';
import { isPreparationChecklistComplete } from './orderPreparationQuality';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type OperationalSlaFlow =
  | 'cash_close'
  | 'claim'
  | 'dispatch'
  | 'new_order'
  | 'payment'
  | 'preparation'
  | 'purchase'
  | 'supplier';

export type OperationalSlaStatus = 'breached' | 'due_soon' | 'healthy';

export type OperationalSlaLine = {
  assignedRole: AdminTeamMember['role'];
  assignedTo?: string;
  dueAt: string;
  elapsedMinutes: number;
  entityId: string;
  flow: OperationalSlaFlow;
  label: string;
  penaltyEstimate: number;
  recommendedAction: string;
  responsibleLabel: string;
  status: OperationalSlaStatus;
  targetMinutes: number;
};

export type OperationalSlaReport = {
  generatedAt: string;
  lines: OperationalSlaLine[];
  summary: {
    breachedCount: number;
    dueSoonCount: number;
    estimatedPenalty: number;
    flowCount: number;
    healthyCount: number;
    worstFlow?: OperationalSlaFlow;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const flowRoles: Record<OperationalSlaFlow, AdminTeamMember['role'][]> = {
  cash_close: ['cashier', 'accountant', 'owner'],
  claim: ['seller', 'owner'],
  dispatch: ['courier', 'seller', 'owner'],
  new_order: ['seller', 'owner'],
  payment: ['cashier', 'accountant', 'owner'],
  preparation: ['seller', 'owner'],
  purchase: ['seller', 'owner'],
  supplier: ['accountant', 'owner'],
};

const flowTargets: Record<OperationalSlaFlow, number> = {
  cash_close: 30,
  claim: 8 * 60,
  dispatch: 90,
  new_order: 15,
  payment: 45,
  preparation: 75,
  purchase: 48 * 60,
  supplier: 24 * 60,
};

const getAssignee = (teamMembers: AdminTeamMember[], flow: OperationalSlaFlow) => {
  const roles = flowRoles[flow];
  const member = teamMembers.find((candidate) => roles.includes(candidate.role));

  return {
    assignedRole: roles[0],
    assignedTo: member?.email,
    responsibleLabel: member?.email ?? roles[0],
  };
};

const getStatus = (elapsedMinutes: number, targetMinutes: number): OperationalSlaStatus => {
  if (elapsedMinutes >= targetMinutes) {
    return 'breached';
  }

  if (elapsedMinutes >= targetMinutes * 0.75) {
    return 'due_soon';
  }

  return 'healthy';
};

const createLine = ({
  elapsedMinutes,
  entityId,
  flow,
  label,
  now,
  penaltyEstimate,
  recommendedAction,
  targetMinutes = flowTargets[flow],
  teamMembers,
}: {
  elapsedMinutes: number;
  entityId: string;
  flow: OperationalSlaFlow;
  label: string;
  now: Date;
  penaltyEstimate: number;
  recommendedAction: string;
  targetMinutes?: number;
  teamMembers: AdminTeamMember[];
}): OperationalSlaLine => {
  const assignee = getAssignee(teamMembers, flow);

  return {
    ...assignee,
    dueAt: new Date(now.getTime() + Math.max(0, targetMinutes - elapsedMinutes) * 60000).toISOString(),
    elapsedMinutes,
    entityId,
    flow,
    label,
    penaltyEstimate: roundMoney(penaltyEstimate),
    recommendedAction,
    status: getStatus(elapsedMinutes, targetMinutes),
    targetMinutes,
  };
};

const getLatestPreparationByOrderId = (preparations: OrderPreparationRecord[]) =>
  preparations.reduce<Map<string, OrderPreparationRecord>>((map, preparation) => {
    const current = map.get(preparation.orderId);

    if (!current || Date.parse(preparation.updatedAt) > Date.parse(current.updatedAt)) {
      map.set(preparation.orderId, preparation);
    }

    return map;
  }, new Map());

const getMinutesSince = (value: string | undefined, now: Date) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : Math.max(0, Math.floor((now.getTime() - timestamp) / 60000));
};

export const buildOperationalSlaReport = ({
  cashClosurePreview,
  claims,
  now = new Date(),
  orders,
  paymentReconciliationReport,
  preparations,
  purchases,
  teamMembers,
}: {
  cashClosurePreview: CashClosure;
  claims: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  preparations: OrderPreparationRecord[];
  purchases: PurchaseEntry[];
  teamMembers: AdminTeamMember[];
}): OperationalSlaReport => {
  const lines: OperationalSlaLine[] = [];
  const preparationByOrderId = getLatestPreparationByOrderId(preparations);

  orders
    .filter((order) => order.status === 'pending')
    .forEach((order) => {
      const elapsedMinutes = getAdminOrderAgeMinutes(order.createdAt, now.getTime());

      lines.push(createLine({
        elapsedMinutes,
        entityId: order.id,
        flow: 'new_order',
        label: `${order.id} - ${order.customerName}`,
        now,
        penaltyEstimate: order.total * 0.02,
        recommendedAction: 'Confirmar disponibilidad, pago y siguiente estado.',
        teamMembers,
      }));
    });

  paymentReconciliationReport.issues.forEach((issue) => {
    const order = orders.find((candidate) => candidate.id === issue.orderId);
    const elapsedMinutes = getMinutesSince(order?.paymentProofSubmittedAt ?? order?.createdAt, now);

    lines.push(createLine({
      elapsedMinutes,
      entityId: issue.orderId,
      flow: 'payment',
      label: `${issue.orderId} - ${issue.title}`,
      now,
      penaltyEstimate: issue.severity === 'high' ? (order?.total ?? 0) * 0.05 : (order?.total ?? 0) * 0.02,
      recommendedAction: 'Validar comprobante y actualizar estado de pago.',
      targetMinutes: issue.severity === 'high' ? 30 : flowTargets.payment,
      teamMembers,
    }));
  });

  orders
    .filter((order) => order.status === 'confirmed')
    .forEach((order) => {
      const preparation = preparationByOrderId.get(order.id);

      if (preparation && isPreparationChecklistComplete(preparation.checklist)) {
        return;
      }

      const elapsedMinutes = getAdminOrderAgeMinutes(order.createdAt, now.getTime());

      lines.push(createLine({
        elapsedMinutes,
        entityId: order.id,
        flow: 'preparation',
        label: `${order.id} - ${order.customerName}`,
        now,
        penaltyEstimate: order.total * 0.03,
        recommendedAction: 'Completar checklist, faltantes y evidencia de preparacion.',
        teamMembers,
      }));
    });

  orders
    .filter((order) => order.status === 'ready')
    .forEach((order) => {
      const elapsedMinutes = getMinutesSince(preparationByOrderId.get(order.id)?.updatedAt ?? order.createdAt, now);

      lines.push(createLine({
        elapsedMinutes,
        entityId: order.id,
        flow: 'dispatch',
        label: `${order.id} - ${order.customerName}`,
        now,
        penaltyEstimate: order.deliveryMethod === 'delivery' ? order.total * 0.04 : order.total * 0.015,
        recommendedAction: 'Asignar repartidor, confirmar salida o cerrar recojo.',
        targetMinutes: order.deliveryMethod === 'delivery' ? flowTargets.dispatch : 60,
        teamMembers,
      }));
    });

  claims
    .filter((claim) => claim.status === 'open' || claim.status === 'in_review')
    .forEach((claim) => {
      const elapsedMinutes = getMinutesSince(claim.createdAt, now);
      const targetMinutes = getOrderClaimSlaHours(claim.reason) * 60;

      lines.push(createLine({
        elapsedMinutes,
        entityId: claim.id,
        flow: 'claim',
        label: `${claim.orderId} - ${claim.customerName}`,
        now,
        penaltyEstimate: claim.compensation?.amount ?? claim.total * 0.08,
        recommendedAction: 'Contactar cliente, definir compensacion y cerrar reclamo.',
        targetMinutes,
        teamMembers,
      }));
    });

  purchases
    .filter((purchase) => purchase.status === 'pending')
    .forEach((purchase) => {
      const elapsedMinutes = getMinutesSince(purchase.createdAt, now);
      const expectedAt = Date.parse(purchase.expectedAt ?? '');
      const targetMinutes = Number.isNaN(expectedAt)
        ? flowTargets.purchase
        : Math.max(60, Math.floor((expectedAt - Date.parse(purchase.createdAt)) / 60000));

      lines.push(createLine({
        elapsedMinutes,
        entityId: purchase.id,
        flow: 'purchase',
        label: `${purchase.productName} - ${purchase.supplierName}`,
        now,
        penaltyEstimate: purchase.quantity * purchase.unitCost * 0.03,
        recommendedAction: 'Confirmar recepcion, diferencia o reprogramacion.',
        targetMinutes,
        teamMembers,
      }));
    });

  purchases
    .filter((purchase) => purchase.supplierInvoiceStatus === 'observed' || (purchase.creditNoteAmount ?? 0) > 0)
    .forEach((purchase) => {
      const elapsedMinutes = getMinutesSince(purchase.receivedAt ?? purchase.createdAt, now);

      lines.push(createLine({
        elapsedMinutes,
        entityId: purchase.id,
        flow: 'supplier',
        label: `${purchase.supplierName} - ${purchase.productName}`,
        now,
        penaltyEstimate: Math.max(purchase.creditNoteAmount ?? 0, Math.abs((purchase.supplierInvoiceAmount ?? 0) - purchase.quantity * purchase.unitCost)),
        recommendedAction: 'Cerrar diferencia, nota de credito o deuda con proveedor.',
        teamMembers,
      }));
    });

  if (Math.abs(cashClosurePreview.difference) >= 0.01) {
    lines.push(createLine({
      elapsedMinutes: 0,
      entityId: cashClosurePreview.businessDate,
      flow: 'cash_close',
      label: `Caja ${cashClosurePreview.businessDate}`,
      now,
      penaltyEstimate: Math.abs(cashClosurePreview.difference),
      recommendedAction: 'Registrar motivo, recontar caja y solicitar aprobacion si aplica.',
      targetMinutes: flowTargets.cash_close,
      teamMembers,
    }));
  }

  const sortedLines = lines.sort((first, second) => {
    const statusRank: Record<OperationalSlaStatus, number> = { breached: 0, due_soon: 1, healthy: 2 };

    return statusRank[first.status] - statusRank[second.status] || second.penaltyEstimate - first.penaltyEstimate;
  });
  const breachedCount = sortedLines.filter((line) => line.status === 'breached').length;
  const dueSoonCount = sortedLines.filter((line) => line.status === 'due_soon').length;
  const healthyCount = sortedLines.filter((line) => line.status === 'healthy').length;
  const worstLine = sortedLines[0];

  return {
    generatedAt: now.toISOString(),
    lines: sortedLines,
    summary: {
      breachedCount,
      dueSoonCount,
      estimatedPenalty: roundMoney(sortedLines.reduce((total, line) => total + line.penaltyEstimate, 0)),
      flowCount: new Set(sortedLines.map((line) => line.flow)).size,
      healthyCount,
      worstFlow: worstLine?.flow,
    },
  };
};
