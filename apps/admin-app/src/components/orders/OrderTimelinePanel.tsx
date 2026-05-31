import { Text, View } from 'react-native';

import { formatCurrency } from '@appmayda/shared/admin';
import type {
  AdminOrder,
  AdminOrderCourierHistoryEvent,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
  AuditEvent,
  OrderClaim,
  OrderPreparationRecord,
  PaymentReconciliationIssue,
  ReturnsRefundsReport,
  StockMovement,
} from '@appmayda/shared/admin';
import { getOrderClaimReasonLabel, getOrderClaimStatusLabel } from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';
import type { OrderTimelineEvent } from '../../types/admin';
import { formatOrderDate, formatOrderTime, orderStatusMeta, paymentStatusMeta } from './orderPresentation';

const getOrderStatusHistoryActor = (event: AdminOrderStatusHistoryEvent) => {
  const actorEmail = event.actorEmail.trim();

  if (actorEmail) {
    return actorEmail;
  }

  if (event.source === 'order_created' || event.source === 'local_snapshot') {
    return 'cliente';
  }

  return 'sistema';
};

const getOrderStatusHistoryTransition = (event: AdminOrderStatusHistoryEvent) => {
  const nextStatus = orderStatusMeta[event.nextStatus]?.label ?? event.nextStatus;

  if (!event.previousStatus) {
    return `Creado como ${nextStatus}`;
  }

  const previousStatus = orderStatusMeta[event.previousStatus]?.label ?? event.previousStatus;

  return `${previousStatus} -> ${nextStatus}`;
};

const getCourierHistoryActor = (event: AdminOrderCourierHistoryEvent) => {
  const actorEmail = event.actorEmail.trim();

  return actorEmail || (event.source === 'local_snapshot' ? 'sistema' : 'admin');
};

const formatCourierHistoryEmail = (email?: string) => email?.trim() || 'Sin repartidor';

const getPaymentHistoryActor = (event: AdminOrderPaymentHistoryEvent) => {
  const actorEmail = event.actorEmail.trim();

  return actorEmail || (event.source === 'local_snapshot' ? 'sistema' : 'admin');
};

const getPaymentHistoryTransition = (event: AdminOrderPaymentHistoryEvent) => {
  const nextStatus = paymentStatusMeta[event.nextPaymentStatus]?.label ?? event.nextPaymentStatus;

  if (!event.previousPaymentStatus) {
    return `Registrado como ${nextStatus}`;
  }

  const previousStatus = paymentStatusMeta[event.previousPaymentStatus]?.label ?? event.previousPaymentStatus;

  return `${previousStatus} -> ${nextStatus}`;
};

const hiddenOrderAuditTimelineActions = new Set([
  'order_status_changed',
  'order_courier_assigned',
  'order_internal_note_updated',
  'order_payment_status_changed',
]);

const getAuditTimelineTitle = (event: AuditEvent) => {
  if (event.action === 'order_eta_updated') {
    return 'ETA actualizado';
  }

  if (event.action === 'order_payment_status_changed') {
    return 'Estado de pago';
  }

  return event.action.replace(/_/g, ' ');
};

const getTimelineTimestamp = (value: string) => {
  const timestamp = Date.parse(value);

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const formatStockMovementQuantity = (quantity: number) => `${quantity > 0 ? '+' : ''}${quantity}`;

const summarizeOrderStockItems = (order: AdminOrder) => {
  const itemSummary = order.items
    .slice(0, 3)
    .map((item) => `${item.quantity} ${item.productName}`)
    .join(', ');
  const extraItems = order.items.length > 3 ? ` y ${order.items.length - 3} mas` : '';
  const totalQuantity = order.items.reduce((total, item) => total + item.quantity, 0);

  return `${totalQuantity} unidades comprometidas: ${itemSummary}${extraItems}`;
};

type ReturnRefundLine = ReturnsRefundsReport['lines'][number];

const getClaimTimelineTone = (claim: OrderClaim): OrderTimelineEvent['tone'] => {
  if (claim.status === 'resolved') {
    return 'green';
  }

  if (claim.status === 'rejected') {
    return 'slate';
  }

  return claim.status === 'open' ? 'red' : 'yellow';
};

const getPaymentIssueTone = (issue: PaymentReconciliationIssue): OrderTimelineEvent['tone'] =>
  issue.severity === 'high' ? 'red' : issue.severity === 'medium' ? 'yellow' : 'slate';

const summarizePreparation = (preparation: OrderPreparationRecord) => {
  const lines = preparation.checklist.productLines ?? [];
  const missingQuantity = lines.reduce((total, line) => total + Math.max(0, line.missingQuantity), 0);
  const substitutionCount = lines.filter((line) => line.substitutedWith).length;
  const evidence = [preparation.photoUri ? 'foto' : '', preparation.deliveryEvidenceUri ? 'entrega' : '']
    .filter(Boolean)
    .join(' + ');

  return [
    `${preparation.preparedBy} preparo el pedido`,
    missingQuantity > 0 ? `${missingQuantity} unidades faltantes` : 'productos confirmados',
    substitutionCount > 0 ? `${substitutionCount} sustitucion(es)` : '',
    evidence ? `evidencia: ${evidence}` : '',
  ].filter(Boolean).join(' · ');
};

export const buildOrderTimelineEvents = ({
  auditEvents,
  claims = [],
  courierHistory,
  order,
  paymentHistory,
  paymentReconciliationIssues = [],
  preparation,
  returnsRefundLines = [],
  statusHistory,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  claims?: OrderClaim[];
  courierHistory: AdminOrderCourierHistoryEvent[];
  order: AdminOrder;
  paymentHistory: AdminOrderPaymentHistoryEvent[];
  paymentReconciliationIssues?: PaymentReconciliationIssue[];
  preparation?: OrderPreparationRecord;
  returnsRefundLines?: ReturnRefundLine[];
  statusHistory: AdminOrderStatusHistoryEvent[];
  stockMovements: StockMovement[];
}): OrderTimelineEvent[] => {
  const events: OrderTimelineEvent[] = [];
  const hasCreationStatusEvent = statusHistory.some((event) => !event.previousStatus);

  if (!hasCreationStatusEvent) {
    events.push({
      at: order.createdAt,
      detail: `${order.customerName} registro ${order.items.length} productos por ${formatCurrency(order.total)}.`,
      id: `order-created-${order.id}`,
      kind: 'status',
      title: 'Pedido recibido',
      tone: 'blue',
    });
  }

  statusHistory.forEach((event) => {
    events.push({
      at: event.changedAt,
      detail: `${getOrderStatusHistoryTransition(event)} por ${getOrderStatusHistoryActor(event)} a las ${formatOrderTime(event.changedAt)}.`,
      id: `status-${event.id}`,
      kind: 'status',
      title: 'Estado del pedido',
      tone: event.nextStatus === 'cancelled' ? 'red' : event.nextStatus === 'delivered' ? 'green' : 'blue',
    });
  });

  courierHistory.forEach((event) => {
    events.push({
      at: event.changedAt,
      detail: `${formatCourierHistoryEmail(event.previousCourierEmail)} -> ${formatCourierHistoryEmail(
        event.nextCourierEmail,
      )} por ${getCourierHistoryActor(event)} a las ${formatOrderTime(event.changedAt)}.`,
      id: `courier-${event.id}`,
      kind: 'courier',
      title: 'Repartidor',
      tone: event.nextCourierEmail ? 'green' : 'yellow',
    });
  });

  paymentHistory.forEach((event) => {
    const note = event.note?.trim();

    events.push({
      at: event.changedAt,
      detail: `${getPaymentHistoryTransition(event)} por ${getPaymentHistoryActor(event)} a las ${formatOrderTime(
        event.changedAt,
      )}${note ? `. Nota: ${note}` : '.'}`,
      id: `payment-${event.id}`,
      kind: 'payment',
      title: 'Pago',
      tone:
        event.nextPaymentStatus === 'rejected'
          ? 'red'
          : event.nextPaymentStatus === 'verified'
            ? 'green'
            : event.nextPaymentStatus === 'refunded'
              ? 'blue'
              : 'yellow',
    });
  });

  if (order.paymentProofSubmittedAt || order.paymentOperationNumber || order.paymentProofImageUrl) {
    events.push({
      at: order.paymentProofSubmittedAt ?? order.createdAt,
      detail: `${order.paymentMethod} · operacion ${order.paymentOperationNumber ?? 'sin numero'} · comprobante ${
        order.paymentProofImageUrl ? 'adjunto' : 'sin imagen'
      }.`,
      id: `payment-proof-${order.id}`,
      kind: 'payment',
      title: 'Comprobante recibido',
      tone: order.paymentStatus === 'verified' ? 'green' : order.paymentStatus === 'rejected' ? 'red' : 'yellow',
    });
  }

  paymentReconciliationIssues.forEach((issue) => {
    events.push({
      at: order.paymentProofSubmittedAt ?? order.createdAt,
      detail: `${issue.detail} · sugerido: ${paymentStatusMeta[issue.recommendedStatus]?.label ?? issue.recommendedStatus}.`,
      id: `payment-issue-${issue.id}`,
      kind: 'payment',
      title: 'Auditoria de pago',
      tone: getPaymentIssueTone(issue),
    });
  });

  if (preparation) {
    events.push({
      at: preparation.updatedAt,
      detail: summarizePreparation(preparation),
      id: `preparation-${preparation.id}`,
      kind: 'stock',
      title: 'Preparacion',
      tone: (preparation.checklist.productLines ?? []).some((line) => line.missingQuantity > 0) ? 'yellow' : 'green',
    });

    if (preparation.deliveryEvidenceAt || preparation.deliveryEvidenceUri) {
      events.push({
        at: preparation.deliveryEvidenceAt ?? preparation.updatedAt,
        detail: preparation.deliveryEvidenceUri ? 'Evidencia de entrega adjunta.' : 'Entrega marcada con evidencia operativa.',
        id: `delivery-evidence-${preparation.id}`,
        kind: 'courier',
        title: 'Evidencia de entrega',
        tone: 'green',
      });
    }
  }

  const claimsById = new Map(claims.map((claim) => [claim.id, claim]));

  claims.forEach((claim) => {
    events.push({
      at: claim.resolvedAt ?? claim.updatedAt ?? claim.createdAt,
      detail: `${getOrderClaimReasonLabel(claim.reason)} · ${getOrderClaimStatusLabel(claim.status)} · ${
        claim.note ?? claim.impact.summary
      }`,
      id: `claim-${claim.id}`,
      kind: 'audit',
      title: 'Reclamo',
      tone: getClaimTimelineTone(claim),
    });
  });

  returnsRefundLines.forEach((line) => {
    const claim = claimsById.get(line.claimId);

    events.push({
      at: claim?.resolvedAt ?? claim?.updatedAt ?? claim?.createdAt ?? order.createdAt,
      detail: `${line.statusLabel} · ${line.paymentAction} · ${line.stockAction} · ${line.nextAction}`,
      id: `return-refund-${line.claimId}`,
      kind: 'audit',
      title: 'Devolucion o reembolso',
      tone: line.risk === 'high' ? 'red' : line.risk === 'medium' ? 'yellow' : 'green',
    });
  });

  const noteAuditEvents = auditEvents.filter((event) => event.action === 'order_internal_note_updated');

  noteAuditEvents.forEach((event) => {
    events.push({
      at: event.createdAt,
      detail: `${event.detail} por ${event.actorEmail || 'admin'} a las ${formatOrderTime(event.createdAt)}.`,
      id: `note-${event.id}`,
      kind: 'note',
      title: 'Nota interna',
      tone: 'yellow',
    });
  });

  if (order.internalNote?.trim() && noteAuditEvents.length === 0) {
    events.push({
      at: order.createdAt,
      detail: order.internalNote.trim(),
      id: `note-current-${order.id}`,
      kind: 'note',
      title: 'Nota interna',
      tone: 'yellow',
    });
  }

  auditEvents
    .filter((event) => !hiddenOrderAuditTimelineActions.has(event.action))
    .forEach((event) => {
      events.push({
        at: event.createdAt,
        detail: `${event.detail} por ${event.actorEmail || 'admin'} a las ${formatOrderTime(event.createdAt)}.`,
        id: `audit-${event.id}`,
        kind: 'audit',
        title: getAuditTimelineTitle(event),
        tone: event.riskLevel === 'high' ? 'red' : 'slate',
      });
    });

  if (order.items.length > 0) {
    events.push({
      at: order.createdAt,
      detail: summarizeOrderStockItems(order),
      id: `stock-order-${order.id}`,
      kind: 'stock',
      title: 'Stock del pedido',
      tone: 'slate',
    });
  }

  stockMovements.forEach((movement) => {
    events.push({
      at: movement.createdAt,
      detail: `${movement.productName}: ${formatStockMovementQuantity(movement.quantity)}. ${movement.reason}`,
      id: `stock-${movement.id}`,
      kind: 'stock',
      title: movement.type === 'restore' ? 'Stock restaurado' : 'Movimiento de stock',
      tone: movement.type === 'restore' ? 'green' : movement.quantity < 0 ? 'red' : 'slate',
    });
  });

  return events.sort((first, second) => getTimelineTimestamp(second.at) - getTimelineTimestamp(first.at));
};

export function OrderTimelinePanel({ events }: { events: OrderTimelineEvent[] }) {
  const visibleEvents = events;

  return (
    <View style={styles.orderStatusHistoryPanel}>
      <View style={styles.orderStatusHistoryHeader}>
        <Text style={styles.orderOpsLabel}>Timeline del pedido</Text>
        <Text style={styles.orderStatusHistoryCount}>{events.length}</Text>
      </View>

      {visibleEvents.length > 0 ? (
        <View style={styles.orderStatusHistoryList}>
          {visibleEvents.map((event) => {
            const dotStyle =
              event.tone === 'red'
                ? styles.orderTimelineDotRed
                : event.tone === 'yellow'
                  ? styles.orderTimelineDotYellow
                  : event.tone === 'green'
                    ? styles.orderTimelineDotGreen
                    : event.tone === 'slate'
                      ? styles.orderTimelineDotSlate
                      : styles.orderTimelineDotBlue;

            return (
              <View key={event.id} style={styles.orderStatusHistoryLine}>
                <View style={[styles.orderStatusHistoryDot, dotStyle]} />
                <View style={styles.orderStatusHistoryCopy}>
                  <Text style={styles.orderTimelineTitle}>{event.title}</Text>
                  <Text style={styles.orderStatusHistoryText}>{event.detail}</Text>
                  <Text style={styles.orderStatusHistoryMeta}>{formatOrderDate(event.at)}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={styles.orderStatusHistoryEmpty}>Sin eventos registrados todavia.</Text>
      )}
    </View>
  );
}
