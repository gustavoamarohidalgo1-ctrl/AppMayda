import type {
  AdminOrder,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
} from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { PurchaseEntry } from '../services/purchaseService';
import type { OrderClaim } from './orderClaims';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { ReturnsRefundsReport } from './returnsRefunds';

export type OperationalEventKind =
  | 'cash_closed'
  | 'claim_opened'
  | 'order_created'
  | 'payment_validated'
  | 'purchase_received'
  | 'refund_approved'
  | 'stock_deducted'
  | 'stock_reserved';

export type OperationalEventConsistencyStatus = 'broken' | 'ok' | 'warning';

export type OperationalEventLedgerLine = {
  actor: string;
  consistencyIssue?: string;
  consistencyStatus: OperationalEventConsistencyStatus;
  detail: string;
  entityId: string;
  entityType: string;
  id: string;
  kind: OperationalEventKind;
  occurredAt: string;
  relatedOrderId?: string;
  source: string;
  title: string;
  version: number;
};

export type OperationalEventLedgerIssue = {
  detail: string;
  eventId: string;
  kind: OperationalEventKind;
  severity: Exclude<OperationalEventConsistencyStatus, 'ok'>;
};

export type OperationalEventLedgerReport = {
  events: OperationalEventLedgerLine[];
  generatedAt: string;
  inconsistencies: OperationalEventLedgerIssue[];
  summary: {
    brokenCount: number;
    cashClosedCount: number;
    claimOpenedCount: number;
    eventCount: number;
    latestVersion: number;
    orderCreatedCount: number;
    paymentValidatedCount: number;
    purchaseReceivedCount: number;
    refundApprovedCount: number;
    stockDeductedCount: number;
    warningCount: number;
  };
};

type BaseOperationalEvent = Omit<OperationalEventLedgerLine, 'consistencyIssue' | 'consistencyStatus' | 'version'> & {
  initialConsistencyIssue?: string;
  initialConsistencyStatus?: OperationalEventConsistencyStatus;
};

const activeReservationStatuses = new Set(['pending', 'confirmed', 'ready']);

const parseTime = (value: string) => {
  const timestamp = Date.parse(value);

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getAuditActor = (auditEvents: AuditEvent[], entityId: string, actionPattern: RegExp) =>
  auditEvents.find((event) =>
    event.entityId === entityId &&
    actionPattern.test(`${event.action} ${event.detail}`),
  )?.actorEmail;

const hasOrderReference = (movement: StockMovement, orderId: string) =>
  movement.id.includes(orderId) || movement.reason.includes(orderId);

const addEvent = (events: BaseOperationalEvent[], event: BaseOperationalEvent) => {
  events.push(event);
};

const buildBaseEvents = ({
  auditEvents,
  cashClosures,
  claims,
  orderPaymentHistory,
  orders,
  purchases,
  returnsRefundsReport,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  claims: OrderClaim[];
  orderPaymentHistory: AdminOrderPaymentHistoryEvent[];
  orderStatusHistory: AdminOrderStatusHistoryEvent[];
  orders: AdminOrder[];
  purchases: PurchaseEntry[];
  returnsRefundsReport?: ReturnsRefundsReport;
  stockMovements: StockMovement[];
}) => {
  const events: BaseOperationalEvent[] = [];
  const verifiedOrderIds = new Set<string>();

  orders.forEach((order) => {
    addEvent(events, {
      actor: 'system',
      detail: `${order.customerName} · ${order.items.length} lineas · ${roundMoney(order.total)}`,
      entityId: order.id,
      entityType: 'order',
      id: `evt-order-created-${order.id}`,
      kind: 'order_created',
      occurredAt: order.createdAt,
      relatedOrderId: order.id,
      source: order.syncStatus === 'local' || order.syncStatus === 'queued' ? 'orders-local' : 'orders',
      title: `Pedido creado ${order.id}`,
    });

    if (activeReservationStatuses.has(order.status)) {
      order.items.forEach((item) => {
        addEvent(events, {
          actor: 'system',
          detail: `${item.quantity} reservado · ${item.productName}`,
          entityId: item.productId,
          entityType: 'stock',
          id: `evt-stock-reserved-${order.id}-${item.productId}`,
          kind: 'stock_reserved',
          occurredAt: order.createdAt,
          relatedOrderId: order.id,
          source: 'orders-reservation',
          title: `Stock reservado ${item.productName}`,
        });
      });
    }
  });

  orderPaymentHistory.forEach((event) => {
    if (event.nextPaymentStatus !== 'verified') {
      return;
    }

    verifiedOrderIds.add(event.orderId);
    addEvent(events, {
      actor: event.actorEmail || 'system',
      detail: event.note?.trim() || `Pago validado desde ${event.source}.`,
      entityId: event.orderId,
      entityType: 'order',
      id: `evt-payment-validated-${event.id}`,
      kind: 'payment_validated',
      occurredAt: event.changedAt,
      relatedOrderId: event.orderId,
      source: event.source,
      title: `Pago validado ${event.orderId}`,
    });
  });

  orders.forEach((order) => {
    if (order.paymentStatus !== 'verified' || verifiedOrderIds.has(order.id)) {
      return;
    }

    addEvent(events, {
      actor: getAuditActor(auditEvents, order.id, /payment|pago|concili/i) ?? 'system',
      detail: `${order.paymentMethod} verificado sin evento remoto dedicado.`,
      entityId: order.id,
      entityType: 'order',
      id: `evt-payment-current-${order.id}`,
      kind: 'payment_validated',
      occurredAt: order.paymentProofSubmittedAt ?? order.createdAt,
      relatedOrderId: order.id,
      source: 'orders-current-state',
      title: `Pago validado ${order.id}`,
    });
  });

  stockMovements.forEach((movement) => {
    if (movement.type !== 'sale' && movement.quantity >= 0) {
      return;
    }

    const relatedOrder = orders.find((order) => hasOrderReference(movement, order.id));

    addEvent(events, {
      actor: getAuditActor(auditEvents, movement.id, /stock|inventario/i) ?? 'system',
      detail: `${movement.quantity} unidades · ${movement.reason}`,
      entityId: movement.productId,
      entityType: 'stock',
      id: `evt-stock-deducted-${movement.id}`,
      kind: 'stock_deducted',
      occurredAt: movement.createdAt,
      relatedOrderId: relatedOrder?.id,
      source: 'stock_movements',
      title: `Stock descontado ${movement.productName}`,
    });
  });

  purchases
    .filter((purchase) => purchase.status === 'received')
    .forEach((purchase) => {
      addEvent(events, {
        actor: purchase.approvedBy ?? getAuditActor(auditEvents, purchase.id, /purchase|compra|recepc/i) ?? 'system',
        detail: `${purchase.receivedQuantity ?? purchase.quantity} recibidas · ${purchase.supplierName}`,
        entityId: purchase.id,
        entityType: 'purchase',
        id: `evt-purchase-received-${purchase.id}`,
        kind: 'purchase_received',
        occurredAt: purchase.receivedAt ?? purchase.createdAt,
        source: 'purchases',
        title: `Compra recibida ${purchase.productName}`,
      });
    });

  cashClosures.forEach((closure) => {
    const missingReason = Math.abs(closure.difference) >= 0.01 && !closure.differenceReason?.trim();

    addEvent(events, {
      actor: closure.closedBy ?? 'system',
      detail: `Esperado ${roundMoney(closure.expectedTotal)} · contado ${roundMoney(closure.countedTotal)} · dif ${roundMoney(closure.difference)}`,
      entityId: closure.id,
      entityType: 'cash',
      id: `evt-cash-closed-${closure.id}`,
      initialConsistencyIssue: missingReason ? 'Cierre de caja con diferencia sin motivo registrado.' : undefined,
      initialConsistencyStatus: missingReason ? 'warning' : 'ok',
      kind: 'cash_closed',
      occurredAt: closure.closedAt,
      source: 'cash_closures',
      title: `Caja cerrada ${closure.businessDate}`,
    });
  });

  claims.forEach((claim) => {
    addEvent(events, {
      actor: claim.createdBy ?? 'system',
      detail: `${claim.reason} · ${claim.status} · ${claim.customerName}`,
      entityId: claim.id,
      entityType: 'claim',
      id: `evt-claim-opened-${claim.id}`,
      kind: 'claim_opened',
      occurredAt: claim.createdAt,
      relatedOrderId: claim.orderId,
      source: 'order_claims',
      title: `Reclamo abierto ${claim.orderId}`,
    });
  });

  returnsRefundsReport?.lines
    .filter((line) =>
      line.resolutionType === 'refund' &&
      line.refundAmount > 0 &&
      (line.status === 'resolved' || !line.approvalRequired || Boolean(line.approvedBy)),
    )
    .forEach((line) => {
      addEvent(events, {
        actor: line.approvedBy ?? getAuditActor(auditEvents, line.claimId, /refund|reembolso|aprob/i) ?? 'system',
        detail: `Reembolso ${roundMoney(line.refundAmount)} · ${line.reasonLabel}`,
        entityId: line.claimId,
        entityType: 'claim',
        id: `evt-refund-approved-${line.claimId}`,
        kind: 'refund_approved',
        occurredAt: claims.find((claim) => claim.id === line.claimId)?.resolvedAt ??
          claims.find((claim) => claim.id === line.claimId)?.updatedAt ??
          returnsRefundsReport.generatedAt,
        relatedOrderId: line.orderId,
        source: 'returns_refunds',
        title: `Reembolso aprobado ${line.orderId}`,
      });
    });

  return events;
};

const compareEvents = (first: BaseOperationalEvent, second: BaseOperationalEvent) =>
  parseTime(first.occurredAt) - parseTime(second.occurredAt) ||
  first.kind.localeCompare(second.kind) ||
  first.id.localeCompare(second.id);

const getDerivedConsistency = (
  event: BaseOperationalEvent,
  orderCreatedAtById: Map<string, string>,
  claimOpenedAtByOrderId: Map<string, string>,
): { issue?: string; status: OperationalEventConsistencyStatus } => {
  if (event.initialConsistencyStatus && event.initialConsistencyStatus !== 'ok') {
    return { issue: event.initialConsistencyIssue, status: event.initialConsistencyStatus };
  }

  if (event.kind === 'payment_validated') {
    const orderCreatedAt = event.relatedOrderId ? orderCreatedAtById.get(event.relatedOrderId) : undefined;

    if (!orderCreatedAt) {
      return { issue: 'Pago validado sin pedido creado en el libro.', status: 'broken' };
    }

    if (parseTime(event.occurredAt) < parseTime(orderCreatedAt)) {
      return { issue: 'Pago validado antes de la creacion del pedido.', status: 'broken' };
    }
  }

  if (event.kind === 'stock_deducted') {
    if (!event.relatedOrderId) {
      return { issue: 'Stock descontado sin pedido relacionado.', status: 'warning' };
    }

    const orderCreatedAt = orderCreatedAtById.get(event.relatedOrderId);

    if (!orderCreatedAt) {
      return { issue: 'Stock descontado para un pedido que no existe en el libro.', status: 'broken' };
    }

    if (parseTime(event.occurredAt) < parseTime(orderCreatedAt)) {
      return { issue: 'Stock descontado antes de crear el pedido.', status: 'warning' };
    }
  }

  if (event.kind === 'stock_reserved' && event.relatedOrderId && !orderCreatedAtById.has(event.relatedOrderId)) {
    return { issue: 'Reserva de stock sin pedido creado.', status: 'broken' };
  }

  if (event.kind === 'refund_approved') {
    const claimOpenedAt = event.relatedOrderId ? claimOpenedAtByOrderId.get(event.relatedOrderId) : undefined;

    if (!claimOpenedAt) {
      return { issue: 'Reembolso aprobado sin reclamo abierto previo.', status: 'warning' };
    }

    if (parseTime(event.occurredAt) < parseTime(claimOpenedAt)) {
      return { issue: 'Reembolso aprobado antes del reclamo.', status: 'warning' };
    }
  }

  return { status: 'ok' };
};

export const buildOperationalEventLedgerReport = ({
  auditEvents = [],
  cashClosures = [],
  claims = [],
  now = new Date(),
  orderPaymentHistory = [],
  orders,
  orderStatusHistory = [],
  paymentReconciliationReport,
  purchases = [],
  returnsRefundsReport,
  stockMovements = [],
}: {
  auditEvents?: AuditEvent[];
  cashClosures?: CashClosure[];
  claims?: OrderClaim[];
  now?: Date;
  orderPaymentHistory?: AdminOrderPaymentHistoryEvent[];
  orders: AdminOrder[];
  orderStatusHistory?: AdminOrderStatusHistoryEvent[];
  paymentReconciliationReport?: PaymentReconciliationReport;
  purchases?: PurchaseEntry[];
  returnsRefundsReport?: ReturnsRefundsReport;
  stockMovements?: StockMovement[];
}): OperationalEventLedgerReport => {
  const baseEvents = buildBaseEvents({
    auditEvents,
    cashClosures,
    claims,
    orderPaymentHistory,
    orders,
    orderStatusHistory,
    purchases,
    returnsRefundsReport,
    stockMovements,
  }).sort(compareEvents);
  const orderCreatedAtById = new Map(
    baseEvents
      .filter((event) => event.kind === 'order_created')
      .map((event) => [event.entityId, event.occurredAt]),
  );
  const claimOpenedAtByOrderId = new Map<string, string>();

  baseEvents
    .filter((event) => event.kind === 'claim_opened' && event.relatedOrderId)
    .forEach((event) => {
      if (!event.relatedOrderId) {
        return;
      }

      const current = claimOpenedAtByOrderId.get(event.relatedOrderId);

      if (!current || parseTime(event.occurredAt) < parseTime(current)) {
        claimOpenedAtByOrderId.set(event.relatedOrderId, event.occurredAt);
      }
    });

  const events = baseEvents.map<OperationalEventLedgerLine>((event, index) => {
    const derived = getDerivedConsistency(event, orderCreatedAtById, claimOpenedAtByOrderId);

    return {
      actor: event.actor,
      consistencyIssue: derived.issue,
      consistencyStatus: derived.status,
      detail: event.detail,
      entityId: event.entityId,
      entityType: event.entityType,
      id: event.id,
      kind: event.kind,
      occurredAt: event.occurredAt,
      relatedOrderId: event.relatedOrderId,
      source: event.source,
      title: event.title,
      version: index + 1,
    };
  });
  const paymentIssueEvents = paymentReconciliationReport?.issues
    .filter((issue) => !events.some((event) => event.relatedOrderId === issue.orderId && event.kind === 'payment_validated'))
    .map<OperationalEventLedgerIssue>((issue) => ({
      detail: `Pago observado en ${issue.orderId}: ${issue.title}.`,
      eventId: `payment-issue-${issue.id}`,
      kind: 'payment_validated',
      severity: issue.severity === 'high' ? 'broken' : 'warning',
    })) ?? [];
  const inconsistencies = [
    ...events
      .filter((event) => event.consistencyStatus !== 'ok')
      .map<OperationalEventLedgerIssue>((event) => ({
        detail: event.consistencyIssue ?? 'Evento operativo requiere revision.',
        eventId: event.id,
        kind: event.kind,
        severity: event.consistencyStatus === 'broken' ? 'broken' : 'warning',
      })),
    ...paymentIssueEvents,
  ];

  return {
    events,
    generatedAt: now.toISOString(),
    inconsistencies,
    summary: {
      brokenCount: inconsistencies.filter((issue) => issue.severity === 'broken').length,
      cashClosedCount: events.filter((event) => event.kind === 'cash_closed').length,
      claimOpenedCount: events.filter((event) => event.kind === 'claim_opened').length,
      eventCount: events.length,
      latestVersion: events.at(-1)?.version ?? 0,
      orderCreatedCount: events.filter((event) => event.kind === 'order_created').length,
      paymentValidatedCount: events.filter((event) => event.kind === 'payment_validated').length,
      purchaseReceivedCount: events.filter((event) => event.kind === 'purchase_received').length,
      refundApprovedCount: events.filter((event) => event.kind === 'refund_approved').length,
      stockDeductedCount: events.filter((event) => event.kind === 'stock_deducted').length,
      warningCount: inconsistencies.filter((issue) => issue.severity === 'warning').length,
    },
  };
};
