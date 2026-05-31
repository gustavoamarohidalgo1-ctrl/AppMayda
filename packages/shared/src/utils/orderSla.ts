import type {
  AdminOrder,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
} from '../services/adminOrderService';

export type OrderSlaStage =
  | 'confirmed_to_ready'
  | 'payment_pending_to_verified'
  | 'pending_to_confirmed'
  | 'ready_to_delivered';

export type OrderSlaStatus = 'at_risk' | 'breached' | 'met' | 'open';

export type OrderSlaThresholds = Record<OrderSlaStage, number>;

export type OrderSlaLine = {
  completedAt?: string;
  durationMinutes: number;
  label: string;
  orderId: string;
  stage: OrderSlaStage;
  startedAt: string;
  status: OrderSlaStatus;
  targetMinutes: number;
};

export type OrderSlaReport = {
  generatedAt: string;
  lines: OrderSlaLine[];
  summary: {
    atRiskCount: number;
    breachedCount: number;
    metCount: number;
    openCount: number;
    stageCount: number;
    totalCount: number;
    worstStage?: OrderSlaStage;
  };
};

const defaultOrderSlaThresholds: OrderSlaThresholds = {
  confirmed_to_ready: 60,
  payment_pending_to_verified: 45,
  pending_to_confirmed: 15,
  ready_to_delivered: 90,
};

const getTime = (value?: string) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? undefined : timestamp;
};

const getDurationMinutes = (startedAt: string, completedAt: string | undefined, now: Date) => {
  const start = getTime(startedAt) ?? now.getTime();
  const end = getTime(completedAt) ?? now.getTime();

  return Math.max(0, Math.floor((end - start) / 60000));
};

const getSlaStatus = (
  durationMinutes: number,
  targetMinutes: number,
  completedAt: string | undefined,
): OrderSlaStatus => {
  if (durationMinutes >= targetMinutes) {
    return 'breached';
  }

  if (completedAt) {
    return 'met';
  }

  return durationMinutes >= targetMinutes * 0.75 ? 'at_risk' : 'open';
};

const sortByChangedAt = <Event extends { changedAt: string }>(events: Event[]) =>
  [...events].sort((first, second) => Date.parse(first.changedAt) - Date.parse(second.changedAt));

const findStatusTime = (
  history: AdminOrderStatusHistoryEvent[],
  orderId: string,
  status: 'confirmed' | 'delivered' | 'ready',
  after?: string,
) => {
  const afterTime = getTime(after) ?? 0;

  return sortByChangedAt(history)
    .find((event) => event.orderId === orderId && event.nextStatus === status && Date.parse(event.changedAt) >= afterTime)
    ?.changedAt;
};

const findPaymentVerifiedTime = (
  history: AdminOrderPaymentHistoryEvent[],
  orderId: string,
  after?: string,
) => {
  const afterTime = getTime(after) ?? 0;

  return sortByChangedAt(history)
    .find((event) => event.orderId === orderId && event.nextPaymentStatus === 'verified' && Date.parse(event.changedAt) >= afterTime)
    ?.changedAt;
};

const shouldTrackPaymentSla = (order: AdminOrder) =>
  order.paymentStatus === 'pending' ||
  order.paymentStatus === 'review_required' ||
  order.paymentStatus === 'verified' ||
  !!order.paymentProofSubmittedAt;

const createLine = ({
  completedAt,
  label,
  now,
  orderId,
  stage,
  startedAt,
  thresholds,
}: {
  completedAt?: string;
  label: string;
  now: Date;
  orderId: string;
  stage: OrderSlaStage;
  startedAt: string;
  thresholds: OrderSlaThresholds;
}): OrderSlaLine => {
  const durationMinutes = getDurationMinutes(startedAt, completedAt, now);
  const targetMinutes = thresholds[stage];

  return {
    completedAt,
    durationMinutes,
    label,
    orderId,
    stage,
    startedAt,
    status: getSlaStatus(durationMinutes, targetMinutes, completedAt),
    targetMinutes,
  };
};

const stageRank: Record<OrderSlaStatus, number> = {
  breached: 0,
  at_risk: 1,
  open: 2,
  met: 3,
};

export const buildOrderSlaReport = ({
  now = new Date(),
  orders,
  paymentHistory = [],
  statusHistory = [],
  thresholds,
}: {
  now?: Date;
  orders: AdminOrder[];
  paymentHistory?: AdminOrderPaymentHistoryEvent[];
  statusHistory?: AdminOrderStatusHistoryEvent[];
  thresholds?: Partial<OrderSlaThresholds>;
}): OrderSlaReport => {
  const resolvedThresholds = { ...defaultOrderSlaThresholds, ...thresholds };
  const lines = orders.flatMap<OrderSlaLine>((order) => {
    const orderLines: OrderSlaLine[] = [];
    const createdAt = order.createdAt;
    const confirmedAt = findStatusTime(statusHistory, order.id, 'confirmed');
    const readyAt = findStatusTime(statusHistory, order.id, 'ready', confirmedAt);
    const deliveredAt = findStatusTime(statusHistory, order.id, 'delivered', readyAt);

    if (order.status !== 'cancelled') {
      orderLines.push(createLine({
        completedAt: confirmedAt,
        label: `${order.id} - pendiente a confirmado`,
        now,
        orderId: order.id,
        stage: 'pending_to_confirmed',
        startedAt: createdAt,
        thresholds: resolvedThresholds,
      }));
    }

    if (confirmedAt || order.status === 'confirmed' || order.status === 'ready' || order.status === 'delivered') {
      orderLines.push(createLine({
        completedAt: readyAt,
        label: `${order.id} - confirmado a listo`,
        now,
        orderId: order.id,
        stage: 'confirmed_to_ready',
        startedAt: confirmedAt ?? createdAt,
        thresholds: resolvedThresholds,
      }));
    }

    if (readyAt || order.status === 'ready' || order.status === 'delivered') {
      orderLines.push(createLine({
        completedAt: deliveredAt,
        label: `${order.id} - listo a entregado`,
        now,
        orderId: order.id,
        stage: 'ready_to_delivered',
        startedAt: readyAt ?? confirmedAt ?? createdAt,
        thresholds: resolvedThresholds,
      }));
    }

    if (shouldTrackPaymentSla(order)) {
      const paymentStartedAt = order.paymentProofSubmittedAt ?? createdAt;

      orderLines.push(createLine({
        completedAt: findPaymentVerifiedTime(paymentHistory, order.id, paymentStartedAt),
        label: `${order.id} - pago pendiente a verificado`,
        now,
        orderId: order.id,
        stage: 'payment_pending_to_verified',
        startedAt: paymentStartedAt,
        thresholds: resolvedThresholds,
      }));
    }

    return orderLines;
  });
  const sortedLines = lines.sort((first, second) => {
    const statusDelta = stageRank[first.status] - stageRank[second.status];

    if (statusDelta !== 0) {
      return statusDelta;
    }

    return second.durationMinutes - first.durationMinutes;
  });
  const countByStatus = (status: OrderSlaStatus) =>
    sortedLines.filter((line) => line.status === status).length;

  return {
    generatedAt: now.toISOString(),
    lines: sortedLines,
    summary: {
      atRiskCount: countByStatus('at_risk'),
      breachedCount: countByStatus('breached'),
      metCount: countByStatus('met'),
      openCount: countByStatus('open'),
      stageCount: new Set(sortedLines.map((line) => line.stage)).size,
      totalCount: sortedLines.length,
      worstStage: sortedLines[0]?.stage,
    },
  };
};
