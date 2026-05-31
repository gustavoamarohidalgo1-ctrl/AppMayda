import type { AdminOrder } from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { PurchaseEntry } from './purchasePlanning';
import type { OrderClaim } from './orderClaims';
import type { PaymentReconciliationIssue, PaymentReconciliationReport } from './paymentReconciliation';

export type OperationalAnomalyKind =
  | 'cash_close_difference'
  | 'claim_cluster'
  | 'discount_outlier'
  | 'duplicate_payment_proof'
  | 'frequent_cancellation'
  | 'role_change'
  | 'stock_adjustment_pattern'
  | 'supplier_overprice';

export type OperationalAnomalySeverity = 'critical' | 'high' | 'low' | 'medium';
export type OperationalAnomalyArea = 'cash' | 'inventory' | 'orders' | 'payments' | 'purchases' | 'support' | 'team';

export type OperationalAnomalyLine = {
  area: OperationalAnomalyArea;
  detectedAt: string;
  detail: string;
  entityId: string;
  entityLabel: string;
  id: string;
  kind: OperationalAnomalyKind;
  recommendation: string;
  scoreImpact: number;
  severity: OperationalAnomalySeverity;
  title: string;
};

export type OperationalAnomalyReport = {
  generatedAt: string;
  lines: OperationalAnomalyLine[];
  summary: {
    actionCount: number;
    cashAnomalyCount: number;
    criticalCount: number;
    highCount: number;
    lineCount: number;
    paymentAnomalyCount: number;
    riskScore: number;
    stockAnomalyCount: number;
    supplierAnomalyCount: number;
    teamAnomalyCount: number;
  };
};

const DAY_MS = 24 * 60 * 60 * 1000;
const duplicateIssueTypes = new Set<PaymentReconciliationIssue['type']>([
  'duplicate_operation_number',
  'duplicate_payment_proof',
]);

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const isWithinDays = (value: string | undefined, now: Date, days: number) => {
  const timestamp = parseTime(value);

  return timestamp > 0 && now.getTime() - timestamp <= days * DAY_MS;
};

const severityRank: Record<OperationalAnomalySeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const compareLines = (first: OperationalAnomalyLine, second: OperationalAnomalyLine) => {
  if (severityRank[first.severity] !== severityRank[second.severity]) {
    return severityRank[first.severity] - severityRank[second.severity];
  }

  return second.scoreImpact - first.scoreImpact || parseTime(second.detectedAt) - parseTime(first.detectedAt);
};

const getSeverity = (scoreImpact: number): OperationalAnomalySeverity =>
  scoreImpact >= 25 ? 'critical' : scoreImpact >= 18 ? 'high' : scoreImpact >= 10 ? 'medium' : 'low';

const buildStockAdjustmentLines = (stockMovements: StockMovement[], now: Date): OperationalAnomalyLine[] => {
  const adjustments = stockMovements.filter((movement) =>
    isWithinDays(movement.createdAt, now, 14) &&
    (
      movement.type === 'adjustment' ||
      /ajuste|conteo|fisico|diferencia/i.test(movement.reason)
    ),
  );
  const byProduct = adjustments.reduce<Map<string, StockMovement[]>>((groups, movement) => {
    groups.set(movement.productId, [...(groups.get(movement.productId) ?? []), movement]);
    return groups;
  }, new Map<string, StockMovement[]>());

  return [...byProduct.entries()].flatMap<OperationalAnomalyLine>(([productId, movements]) => {
    const absoluteQuantity = movements.reduce((total, movement) => total + Math.abs(movement.quantity), 0);

    if (movements.length < 3 && absoluteQuantity < 10) {
      return [];
    }

    const scoreImpact = Math.min(24, 8 + movements.length * 4 + Math.floor(absoluteQuantity / 5));

    return [{
      area: 'inventory',
      detectedAt: movements[0]?.createdAt ?? now.toISOString(),
      detail: `${movements.length} ajuste(s), impacto neto ${movements.reduce((total, movement) => total + movement.quantity, 0)} und. y absoluto ${absoluteQuantity} und.`,
      entityId: productId,
      entityLabel: movements[0]?.productName ?? productId,
      id: `stock-adjustment-${productId}`,
      kind: 'stock_adjustment_pattern',
      recommendation: 'Revisar kardex, evidencia de conteo y responsable antes de aceptar nuevos ajustes.',
      scoreImpact,
      severity: getSeverity(scoreImpact),
      title: 'Ajustes de stock repetidos',
    }];
  });
};

const buildDiscountLines = (orders: AdminOrder[]): OperationalAnomalyLine[] =>
  orders
    .filter((order) => {
      const discount = Math.max(0, order.discount ?? 0);
      const baseAmount = Math.max(order.subtotal ?? order.total + discount, order.total, 1);
      const rate = discount / baseAmount;

      return discount >= 25 || rate >= 0.2;
    })
    .slice(0, 8)
    .map<OperationalAnomalyLine>((order) => {
      const discount = Math.max(0, order.discount ?? 0);
      const baseAmount = Math.max(order.subtotal ?? order.total + discount, order.total, 1);
      const rate = discount / baseAmount;
      const scoreImpact = Math.min(22, 10 + Math.round(rate * 40) + Math.floor(discount / 25));

      return {
        area: 'orders',
        detectedAt: order.createdAt,
        detail: `Descuento ${roundMoney(discount)} sobre base ${roundMoney(baseAmount)} (${Math.round(rate * 100)}%).`,
        entityId: order.id,
        entityLabel: order.customerName,
        id: `discount-${order.id}`,
        kind: 'discount_outlier',
        recommendation: 'Validar autorizacion, margen real y motivo comercial antes de repetir el descuento.',
        scoreImpact,
        severity: getSeverity(scoreImpact),
        title: 'Descuento fuera de norma',
      };
    });

const buildCancellationLines = (orders: AdminOrder[], now: Date): OperationalAnomalyLine[] => {
  const cancelledOrders = orders.filter((order) => order.status === 'cancelled' && isWithinDays(order.createdAt, now, 30));
  const byPhone = cancelledOrders.reduce<Map<string, AdminOrder[]>>((groups, order) => {
    groups.set(order.customerPhone, [...(groups.get(order.customerPhone) ?? []), order]);
    return groups;
  }, new Map<string, AdminOrder[]>());

  return [...byPhone.entries()].flatMap<OperationalAnomalyLine>(([phone, customerOrders]) => {
    if (customerOrders.length < 2) {
      return [];
    }

    const scoreImpact = Math.min(20, 8 + customerOrders.length * 5);

    return [{
      area: 'orders',
      detectedAt: customerOrders[0]?.createdAt ?? now.toISOString(),
      detail: `${customerOrders.length} anulacion(es) recientes del mismo telefono.`,
      entityId: phone,
      entityLabel: customerOrders[0]?.customerName ?? phone,
      id: `cancellations-${phone}`,
      kind: 'frequent_cancellation',
      recommendation: 'Revisar historial del cliente, pagos rechazados y causa de anulacion antes de confirmar nuevos pedidos.',
      scoreImpact,
      severity: getSeverity(scoreImpact),
      title: 'Anulaciones frecuentes',
    }];
  });
};

const buildPaymentDuplicateLines = (report: PaymentReconciliationReport, now: Date): OperationalAnomalyLine[] =>
  report.issues
    .filter((issue) => duplicateIssueTypes.has(issue.type))
    .slice(0, 8)
    .map<OperationalAnomalyLine>((issue) => ({
      area: 'payments',
      detectedAt: now.toISOString(),
      detail: `${issue.detail} Relacionados: ${issue.relatedOrderIds.join(', ') || 'sin relacionados'}.`,
      entityId: issue.orderId,
      entityLabel: issue.title,
      id: `duplicate-payment-${issue.id}`,
      kind: 'duplicate_payment_proof',
      recommendation: 'Bloquear entrega hasta conciliar operacion, comprobante y monto contra caja digital.',
      scoreImpact: issue.type === 'duplicate_payment_proof' ? 24 : 20,
      severity: issue.type === 'duplicate_payment_proof' ? 'high' : 'medium',
      title: 'Comprobante u operacion duplicada',
    }));

const buildCashClosureLines = (cashClosures: CashClosure[]): OperationalAnomalyLine[] =>
  cashClosures
    .filter((closure) => {
      const difference = Math.abs(closure.difference);
      const rate = difference / Math.max(closure.expectedTotal, 1);

      return difference >= 10 || rate >= 0.05 || (difference > 0 && !closure.differenceReason?.trim());
    })
    .slice(0, 8)
    .map<OperationalAnomalyLine>((closure) => {
      const difference = Math.abs(closure.difference);
      const rate = difference / Math.max(closure.expectedTotal, 1);
      const missingReason = difference > 0 && !closure.differenceReason?.trim();
      const scoreImpact = Math.min(26, 10 + Math.floor(difference / 10) + Math.round(rate * 50) + (missingReason ? 6 : 0));

      return {
        area: 'cash',
        detectedAt: closure.closedAt,
        detail: `Diferencia ${roundMoney(closure.difference)} sobre esperado ${roundMoney(closure.expectedTotal)}${missingReason ? ' sin motivo registrado' : ''}.`,
        entityId: closure.id,
        entityLabel: closure.businessDate,
        id: `cash-difference-${closure.id}`,
        kind: 'cash_close_difference',
        recommendation: 'Exigir motivo, conteo doble y revision de pagos antes de cerrar la caja siguiente.',
        scoreImpact,
        severity: getSeverity(scoreImpact),
        title: 'Cierre de caja sospechoso',
      };
    });

const buildClaimClusterLines = (claims: OrderClaim[], now: Date): OperationalAnomalyLine[] => {
  const recentClaims = claims.filter((claim) => claim.status !== 'rejected' && isWithinDays(claim.createdAt, now, 45));
  const byPhone = recentClaims.reduce<Map<string, OrderClaim[]>>((groups, claim) => {
    groups.set(claim.customerPhone, [...(groups.get(claim.customerPhone) ?? []), claim]);
    return groups;
  }, new Map<string, OrderClaim[]>());

  return [...byPhone.entries()].flatMap<OperationalAnomalyLine>(([phone, customerClaims]) => {
    if (customerClaims.length < 2) {
      return [];
    }

    const exposure = customerClaims.reduce((total, claim) => total + (claim.compensation?.amount ?? claim.total * 0.05), 0);
    const scoreImpact = Math.min(22, 8 + customerClaims.length * 4 + Math.floor(exposure / 10));

    return [{
      area: 'support',
      detectedAt: customerClaims[0]?.createdAt ?? now.toISOString(),
      detail: `${customerClaims.length} reclamo(s) recientes, exposicion estimada ${roundMoney(exposure)}.`,
      entityId: phone,
      entityLabel: customerClaims[0]?.customerName ?? phone,
      id: `claim-cluster-${phone}`,
      kind: 'claim_cluster',
      recommendation: 'Revisar si hay abuso, error recurrente de preparacion o promesa comercial incumplida.',
      scoreImpact,
      severity: getSeverity(scoreImpact),
      title: 'Cliente con reclamos repetidos',
    }];
  });
};

const isRoleChangeAudit = (event: AuditEvent) =>
  event.entityType === 'admin_user' ||
  /rol|role|permiso|usuario|admin/i.test(`${event.action} ${event.detail}`);

const buildRoleChangeLines = (auditEvents: AuditEvent[], now: Date): OperationalAnomalyLine[] => {
  const roleEvents = auditEvents.filter((event) => isRoleChangeAudit(event) && isWithinDays(event.createdAt, now, 30));
  const byActor = roleEvents.reduce<Map<string, AuditEvent[]>>((groups, event) => {
    groups.set(event.actorEmail, [...(groups.get(event.actorEmail) ?? []), event]);
    return groups;
  }, new Map<string, AuditEvent[]>());

  return [...byActor.entries()].flatMap<OperationalAnomalyLine>(([actorEmail, events]) => {
    if (events.length < 2 && !events.some((event) => event.riskLevel === 'high')) {
      return [];
    }

    const scoreImpact = Math.min(24, 10 + events.length * 4 + (events.some((event) => event.riskLevel === 'high') ? 6 : 0));

    return [{
      area: 'team',
      detectedAt: events[0]?.createdAt ?? now.toISOString(),
      detail: `${events.length} cambio(s) de rol, permiso o usuario por ${actorEmail}.`,
      entityId: actorEmail,
      entityLabel: actorEmail,
      id: `role-change-${actorEmail}`,
      kind: 'role_change',
      recommendation: 'Confirmar aprobacion del dueno y retirar permisos temporales que ya no correspondan.',
      scoreImpact,
      severity: getSeverity(scoreImpact),
      title: 'Cambio de rol inusual',
    }];
  });
};

const buildSupplierOverpriceLines = (purchases: PurchaseEntry[]): OperationalAnomalyLine[] =>
  purchases
    .filter((purchase) => {
      const previousCost = Math.max(0, purchase.previousUnitCost ?? 0);
      const invoiceAmount = Math.max(0, purchase.supplierInvoiceAmount ?? purchase.quantity * purchase.unitCost);
      const expectedAmount = Math.max(0, purchase.quantity * purchase.unitCost);

      return (
        (previousCost > 0 && purchase.unitCost > previousCost * 1.25) ||
        (expectedAmount > 0 && invoiceAmount > expectedAmount * 1.1)
      );
    })
    .slice(0, 8)
    .map<OperationalAnomalyLine>((purchase) => {
      const previousCost = Math.max(0, purchase.previousUnitCost ?? 0);
      const invoiceAmount = Math.max(0, purchase.supplierInvoiceAmount ?? purchase.quantity * purchase.unitCost);
      const expectedAmount = Math.max(0, purchase.quantity * purchase.unitCost);
      const overpriceRate = previousCost > 0 ? (purchase.unitCost - previousCost) / previousCost : 0;
      const invoiceDifference = Math.max(0, invoiceAmount - expectedAmount);
      const scoreImpact = Math.min(24, 10 + Math.round(overpriceRate * 30) + Math.floor(invoiceDifference / 20));

      return {
        area: 'purchases',
        detectedAt: purchase.receivedAt ?? purchase.createdAt,
        detail: `${purchase.supplierName}: costo ${roundMoney(purchase.unitCost)}${previousCost > 0 ? ` vs previo ${roundMoney(previousCost)}` : ''}, diferencia factura ${roundMoney(invoiceDifference)}.`,
        entityId: purchase.id,
        entityLabel: purchase.productName,
        id: `supplier-overprice-${purchase.id}`,
        kind: 'supplier_overprice',
        recommendation: 'Retener pago pendiente y comparar contra proveedor alternativo antes de aprobar nuevas compras.',
        scoreImpact,
        severity: getSeverity(scoreImpact),
        title: 'Compra con sobreprecio',
      };
    });

export const buildOperationalAnomalyReport = ({
  auditEvents = [],
  cashClosures = [],
  claims = [],
  now = new Date(),
  orders,
  paymentReconciliationReport,
  purchases = [],
  stockMovements = [],
}: {
  auditEvents?: AuditEvent[];
  cashClosures?: CashClosure[];
  claims?: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  purchases?: PurchaseEntry[];
  stockMovements?: StockMovement[];
}): OperationalAnomalyReport => {
  const lines = [
    ...buildStockAdjustmentLines(stockMovements, now),
    ...buildDiscountLines(orders),
    ...buildCancellationLines(orders, now),
    ...buildPaymentDuplicateLines(paymentReconciliationReport, now),
    ...buildCashClosureLines(cashClosures),
    ...buildClaimClusterLines(claims, now),
    ...buildRoleChangeLines(auditEvents, now),
    ...buildSupplierOverpriceLines(purchases),
  ].sort(compareLines);
  const rawScore = lines.reduce((total, line) => total + line.scoreImpact, 0);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      actionCount: lines.filter((line) => line.severity === 'critical' || line.severity === 'high').length,
      cashAnomalyCount: lines.filter((line) => line.area === 'cash').length,
      criticalCount: lines.filter((line) => line.severity === 'critical').length,
      highCount: lines.filter((line) => line.severity === 'high').length,
      lineCount: lines.length,
      paymentAnomalyCount: lines.filter((line) => line.area === 'payments').length,
      riskScore: Math.min(100, rawScore),
      stockAnomalyCount: lines.filter((line) => line.area === 'inventory').length,
      supplierAnomalyCount: lines.filter((line) => line.area === 'purchases').length,
      teamAnomalyCount: lines.filter((line) => line.area === 'team').length,
    },
  };
};
