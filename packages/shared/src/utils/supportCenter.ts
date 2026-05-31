import type { AdminTeamMember } from '../services/adminTeamService';
import type { AdminOrder } from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { CustomerProfile } from '../services/customerProfileService';
import type { StockMovement } from '../services/inventoryService';
import type { AppErrorEvent } from './errorMonitoring';
import type { OutboxEntry } from './outbox';
import type { SyncEvent } from './syncCenter';
import {
  getOrderClaimReasonLabel,
  getOrderClaimSlaHours,
  getOrderClaimStatusLabel,
  suggestOrderClaimCompensation,
  type OrderClaim,
  type OrderClaimReason,
  type OrderClaimStatus,
} from './orderClaims';

export type SupportArea = 'cash' | 'customer_success' | 'delivery' | 'inventory' | 'operations';
export type SupportPriority = 'high' | 'low' | 'medium';
export type Support360ActionTone = 'blue' | 'green' | 'red' | 'yellow';

export type SupportCaseLine = {
  assignedTo?: string;
  compensationAmount: number;
  compensationType: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  dueAt: string;
  hoursToDue: number;
  id: string;
  isOverdue: boolean;
  orderId: string;
  priority: SupportPriority;
  reason: OrderClaimReason;
  reasonLabel: string;
  responsibleArea: SupportArea;
  status: OrderClaimStatus;
  statusLabel: string;
  total: number;
};

export type SupportCustomerHistoryLine = {
  customerName: string;
  customerPhone: string;
  lastClaimAt: string;
  lastReason: OrderClaimReason;
  openCount: number;
  totalClaims: number;
};

export type SupportCenterReport = {
  byArea: Record<SupportArea, number>;
  byReason: Record<OrderClaimReason, number>;
  byStatus: Record<OrderClaimStatus, number>;
  cases: SupportCaseLine[];
  customerHistory: SupportCustomerHistoryLine[];
  generatedAt: string;
  summary: {
    compensationExposure: number;
    dueSoonCount: number;
    highPriorityCount: number;
    openCount: number;
    overdueCount: number;
    resolvedCount: number;
    totalCases: number;
  };
};

export type Support360Action = {
  detail: string;
  id: string;
  label: string;
  tone: Support360ActionTone;
};

export type Support360TimelineLine = {
  at: string;
  detail: string;
  id: string;
  kind: 'audit' | 'cash' | 'claim' | 'error' | 'stock' | 'sync' | 'whatsapp';
  title: string;
};

export type Support360Report = {
  actions: Support360Action[];
  appErrors: AppErrorEvent[];
  auditEvents: AuditEvent[];
  cashClosure?: CashClosure;
  claims: OrderClaim[];
  customerProfile?: CustomerProfile;
  generatedAt: string;
  matchedBy: 'empty' | 'id' | 'none' | 'phone';
  order?: AdminOrder;
  outboxEntries: OutboxEntry[];
  paymentProof: {
    hasOperationNumber: boolean;
    hasProof: boolean;
    status: AdminOrder['paymentStatus'] | 'unknown';
    submittedAt?: string;
  };
  query: string;
  stockMovements: StockMovement[];
  summary: {
    actionCount: number;
    auditCount: number;
    claimCount: number;
    errorCount: number;
    outboxCount: number;
    stockMovementCount: number;
    syncEventCount: number;
    whatsappCount: number;
  };
  syncEvents: SyncEvent[];
  timeline: Support360TimelineLine[];
  whatsappEvents: AuditEvent[];
};

const supportAreas: SupportArea[] = ['cash', 'customer_success', 'delivery', 'inventory', 'operations'];
const MS_PER_HOUR = 60 * 60 * 1000;

const emptyAreaCounts = (): Record<SupportArea, number> => ({
  cash: 0,
  customer_success: 0,
  delivery: 0,
  inventory: 0,
  operations: 0,
});

const emptyReasonCounts = (): Record<OrderClaimReason, number> => ({
  damaged_product: 0,
  delayed_delivery: 0,
  missing_item: 0,
  other: 0,
  payment_issue: 0,
  wrong_product: 0,
});

const emptyStatusCounts = (): Record<OrderClaimStatus, number> => ({
  in_review: 0,
  open: 0,
  rejected: 0,
  resolved: 0,
});

export const getSupportAreaForClaimReason = (reason: OrderClaimReason): SupportArea => {
  if (reason === 'payment_issue') {
    return 'cash';
  }

  if (reason === 'delayed_delivery') {
    return 'delivery';
  }

  if (reason === 'missing_item' || reason === 'wrong_product' || reason === 'damaged_product') {
    return 'inventory';
  }

  return 'customer_success';
};

const pickAssignee = ({
  area,
  claim,
  teamMembers,
}: {
  area: SupportArea;
  claim: OrderClaim;
  teamMembers: AdminTeamMember[];
}) => {
  if (claim.assignedTo?.trim()) {
    return claim.assignedTo.trim();
  }

  const rolePreference: Partial<Record<SupportArea, AdminTeamMember['role'][]>> = {
    cash: ['cashier', 'accountant', 'owner'],
    customer_success: ['seller', 'owner'],
    delivery: ['courier', 'seller', 'owner'],
    inventory: ['seller', 'owner'],
    operations: ['owner'],
  };

  return teamMembers.find((member) => rolePreference[area]?.includes(member.role))?.email;
};

const calculatePriority = ({
  hoursToDue,
  status,
  total,
}: {
  hoursToDue: number;
  status: OrderClaimStatus;
  total: number;
}): SupportPriority => {
  if (status === 'resolved' || status === 'rejected') {
    return 'low';
  }

  if (hoursToDue <= 0 || total >= 150) {
    return 'high';
  }

  if (hoursToDue <= 8 || status === 'in_review') {
    return 'medium';
  }

  return 'low';
};

const getClaimDueAt = (claim: OrderClaim) => {
  if (claim.dueAt) {
    return claim.dueAt;
  }

  const createdAt = Date.parse(claim.createdAt);
  const safeCreatedAt = Number.isNaN(createdAt) ? Date.now() : createdAt;

  return new Date(safeCreatedAt + getOrderClaimSlaHours(claim.reason) * MS_PER_HOUR).toISOString();
};

const normalizeSearchText = (value: string) => value.trim().toLowerCase();

const normalizePhoneSearch = (value: string) => value.replace(/\D/g, '');

const isOrderInCashClosure = (closure: CashClosure, order: AdminOrder) => {
  if (closure.snapshot?.orders.some((snapshotOrder) => snapshotOrder.id === order.id)) {
    return true;
  }

  const orderDate = order.createdAt.slice(0, 10);

  return closure.businessDate === orderDate && closure.payments.some((payment) => payment.method === order.paymentMethod);
};

const sortByNewest = <Item extends { createdAt?: string; at?: string }>(items: Item[]) =>
  [...items].sort((first, second) =>
    Date.parse(second.createdAt ?? second.at ?? '') - Date.parse(first.createdAt ?? first.at ?? ''),
  );

const buildSupport360Actions = ({
  appErrors,
  cashClosure,
  claims,
  order,
  outboxEntries,
  stockMovements,
  syncEvents,
}: {
  appErrors: AppErrorEvent[];
  cashClosure?: CashClosure;
  claims: OrderClaim[];
  order: AdminOrder;
  outboxEntries: OutboxEntry[];
  stockMovements: StockMovement[];
  syncEvents: SyncEvent[];
}): Support360Action[] => {
  const actions: Support360Action[] = [];
  const openClaims = claims.filter((claim) => claim.status === 'open' || claim.status === 'in_review');
  const hasSyncRisk = outboxEntries.some((entry) => entry.status === 'failed' || entry.status === 'conflict') ||
    syncEvents.some((event) => event.level === 'error');

  if ((order.paymentMethod === 'Yape' || order.paymentMethod === 'Plin') && !order.paymentProofImageUrl) {
    actions.push({
      detail: 'El pedido usa pago digital y no tiene comprobante adjunto.',
      id: 'request-payment-proof',
      label: 'Solicitar comprobante',
      tone: 'red',
    });
  }

  if (order.paymentStatus === 'review_required' || order.paymentStatus === 'pending') {
    actions.push({
      detail: 'Revisa operacion, comprobante y conciliacion antes de liberar el pedido.',
      id: 'review-payment',
      label: 'Revisar pago',
      tone: order.paymentStatus === 'review_required' ? 'red' : 'yellow',
    });
  }

  if (openClaims.length > 0) {
    actions.push({
      detail: `${openClaims.length} reclamo(s) abierto(s) necesitan responsable y resolucion.`,
      id: 'resolve-claims',
      label: 'Resolver reclamo',
      tone: 'red',
    });
  }

  if (hasSyncRisk) {
    actions.push({
      detail: 'Hay cola, conflicto o error de sincronizacion relacionado al pedido.',
      id: 'retry-sync',
      label: 'Reintentar sync',
      tone: 'yellow',
    });
  }

  if (stockMovements.length === 0 && order.items.length > 0) {
    actions.push({
      detail: 'No se encontraron movimientos de stock ligados a los productos del pedido.',
      id: 'review-stock',
      label: 'Revisar stock',
      tone: 'yellow',
    });
  }

  if (!cashClosure && order.status === 'delivered') {
    actions.push({
      detail: 'Pedido entregado sin cierre de caja visible para su fecha.',
      id: 'review-cash',
      label: 'Revisar caja',
      tone: 'yellow',
    });
  }

  if (appErrors.length > 0) {
    actions.push({
      detail: `${appErrors.length} error(es) de app mencionan este pedido o cliente.`,
      id: 'review-errors',
      label: 'Revisar errores',
      tone: 'red',
    });
  }

  if (actions.length === 0) {
    actions.push({
      detail: 'Pedido sin alertas visibles en soporte 360.',
      id: 'support-ok',
      label: 'Monitorear',
      tone: 'green',
    });
  }

  return actions;
};

export const buildOrderSupport360Report = ({
  appErrorEvents = [],
  auditEvents = [],
  cashClosures = [],
  claims = [],
  customerProfiles = {},
  now = new Date(),
  orders,
  outboxEntries = [],
  query,
  stockMovements = [],
  syncEvents = [],
}: {
  appErrorEvents?: AppErrorEvent[];
  auditEvents?: AuditEvent[];
  cashClosures?: CashClosure[];
  claims?: OrderClaim[];
  customerProfiles?: Record<string, CustomerProfile>;
  now?: Date;
  orders: AdminOrder[];
  outboxEntries?: OutboxEntry[];
  query: string;
  stockMovements?: StockMovement[];
  syncEvents?: SyncEvent[];
}): Support360Report => {
  const normalizedQuery = normalizeSearchText(query);
  const phoneQuery = normalizePhoneSearch(query);
  const emptyReport = {
    actions: [],
    appErrors: [],
    auditEvents: [],
    claims: [],
    generatedAt: now.toISOString(),
    matchedBy: normalizedQuery ? 'none' as const : 'empty' as const,
    outboxEntries: [],
    paymentProof: {
      hasOperationNumber: false,
      hasProof: false,
      status: 'unknown' as const,
    },
    query,
    stockMovements: [],
    summary: {
      actionCount: 0,
      auditCount: 0,
      claimCount: 0,
      errorCount: 0,
      outboxCount: 0,
      stockMovementCount: 0,
      syncEventCount: 0,
      whatsappCount: 0,
    },
    syncEvents: [],
    timeline: [],
    whatsappEvents: [],
  };

  if (!normalizedQuery && !phoneQuery) {
    return emptyReport;
  }

  const order = orders.find((item) => item.id.toLowerCase().includes(normalizedQuery)) ??
    orders.find((item) => phoneQuery.length > 0 && normalizePhoneSearch(item.customerPhone).includes(phoneQuery));

  if (!order) {
    return emptyReport;
  }

  const productIds = new Set(order.items.map((item) => item.productId));
  const relatedClaims = claims.filter((claim) => claim.orderId === order.id);
  const relatedAuditEvents = auditEvents.filter((event) =>
    event.entityId === order.id ||
    event.detail.includes(order.id) ||
    event.detail.includes(order.customerPhone) ||
    event.entityId === order.customerPhone,
  );
  const relatedWhatsappEvents = relatedAuditEvents.filter((event) => event.action.toLowerCase().includes('whatsapp'));
  const relatedStockMovements = stockMovements.filter((movement) => productIds.has(movement.productId));
  const relatedSyncEvents = syncEvents.filter((event) =>
    event.entityId === order.id ||
    event.message.includes(order.id) ||
    event.detail?.includes(order.id),
  );
  const relatedOutboxEntries = outboxEntries.filter((entry) =>
    entry.entityId === order.id ||
    order.items.some((item) => entry.entityId === item.productId),
  );
  const relatedErrors = appErrorEvents.filter((event) =>
    event.entityId === order.id ||
    event.message.includes(order.id) ||
    event.message.includes(order.customerPhone),
  );
  const cashClosure = cashClosures.find((closure) => isOrderInCashClosure(closure, order));
  const actions = buildSupport360Actions({
    appErrors: relatedErrors,
    cashClosure,
    claims: relatedClaims,
    order,
    outboxEntries: relatedOutboxEntries,
    stockMovements: relatedStockMovements,
    syncEvents: relatedSyncEvents,
  });
  const timeline = sortByNewest<Support360TimelineLine>([
    ...relatedAuditEvents.map((event): Support360TimelineLine => ({
      at: event.createdAt,
      detail: event.detail,
      id: `audit-${event.id}`,
      kind: event.action.toLowerCase().includes('whatsapp') ? 'whatsapp' : 'audit',
      title: event.action.replace(/_/g, ' '),
    })),
    ...relatedClaims.map((claim): Support360TimelineLine => ({
      at: claim.updatedAt ?? claim.createdAt,
      detail: `${getOrderClaimReasonLabel(claim.reason)} - ${getOrderClaimStatusLabel(claim.status)}`,
      id: `claim-${claim.id}`,
      kind: 'claim',
      title: 'Reclamo',
    })),
    ...relatedStockMovements.slice(0, 10).map((movement): Support360TimelineLine => ({
      at: movement.createdAt,
      detail: `${movement.productName}: ${movement.quantity > 0 ? '+' : ''}${movement.quantity} (${movement.reason})`,
      id: `stock-${movement.id}`,
      kind: 'stock',
      title: 'Stock',
    })),
    ...relatedSyncEvents.map((event): Support360TimelineLine => ({
      at: event.createdAt,
      detail: event.detail ?? event.message,
      id: `sync-${event.id}`,
      kind: 'sync',
      title: `Sync ${event.level}`,
    })),
    ...relatedErrors.map((event): Support360TimelineLine => ({
      at: event.createdAt,
      detail: event.message,
      id: `error-${event.id}`,
      kind: 'error',
      title: event.action,
    })),
    ...(cashClosure
      ? [{
          at: cashClosure.closedAt,
          detail: `${cashClosure.businessDate} - diferencia ${cashClosure.difference}`,
          id: `cash-${cashClosure.id}`,
          kind: 'cash' as const,
          title: 'Caja cerrada',
        }]
      : []),
  ]).slice(0, 16);

  return {
    actions,
    appErrors: relatedErrors,
    auditEvents: relatedAuditEvents,
    cashClosure,
    claims: relatedClaims,
    customerProfile: customerProfiles[normalizePhoneSearch(order.customerPhone)],
    generatedAt: now.toISOString(),
    matchedBy: order.id.toLowerCase().includes(normalizedQuery) ? 'id' : 'phone',
    order,
    outboxEntries: relatedOutboxEntries,
    paymentProof: {
      hasOperationNumber: Boolean(order.paymentOperationNumber),
      hasProof: Boolean(order.paymentProofImageUrl),
      status: order.paymentStatus,
      submittedAt: order.paymentProofSubmittedAt,
    },
    query,
    stockMovements: relatedStockMovements,
    summary: {
      actionCount: actions.length,
      auditCount: relatedAuditEvents.length,
      claimCount: relatedClaims.length,
      errorCount: relatedErrors.length,
      outboxCount: relatedOutboxEntries.length,
      stockMovementCount: relatedStockMovements.length,
      syncEventCount: relatedSyncEvents.length,
      whatsappCount: relatedWhatsappEvents.length,
    },
    syncEvents: relatedSyncEvents,
    timeline,
    whatsappEvents: relatedWhatsappEvents,
  };
};

export const buildSupportCenterReport = ({
  claims,
  now = new Date(),
  orders = [],
  teamMembers = [],
}: {
  claims: OrderClaim[];
  now?: Date;
  orders?: AdminOrder[];
  teamMembers?: AdminTeamMember[];
}): SupportCenterReport => {
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const byArea = emptyAreaCounts();
  const byReason = emptyReasonCounts();
  const byStatus = emptyStatusCounts();
  const cases = claims.map<SupportCaseLine>((claim) => {
    const area = getSupportAreaForClaimReason(claim.reason);
    const dueAt = getClaimDueAt(claim);
    const dueTime = Date.parse(dueAt);
    const hoursToDue = Number.isNaN(dueTime) ? 0 : Math.ceil((dueTime - now.getTime()) / MS_PER_HOUR);
    const compensation = claim.compensation ?? suggestOrderClaimCompensation(claim);
    const order = orderById.get(claim.orderId);
    const total = Math.max(0, claim.total || order?.total || 0);
    const isOpen = claim.status === 'open' || claim.status === 'in_review';

    byArea[area] += 1;
    byReason[claim.reason] += 1;
    byStatus[claim.status] += 1;

    return {
      assignedTo: pickAssignee({ area, claim, teamMembers }),
      compensationAmount: compensation.amount,
      compensationType: compensation.type,
      createdAt: claim.createdAt,
      customerName: claim.customerName,
      customerPhone: claim.customerPhone,
      dueAt,
      hoursToDue,
      id: claim.id,
      isOverdue: isOpen && hoursToDue <= 0,
      orderId: claim.orderId,
      priority: calculatePriority({ hoursToDue, status: claim.status, total }),
      reason: claim.reason,
      reasonLabel: getOrderClaimReasonLabel(claim.reason),
      responsibleArea: area,
      status: claim.status,
      statusLabel: getOrderClaimStatusLabel(claim.status),
      total,
    };
  }).sort((first, second) => {
    const priorityRank: Record<SupportPriority, number> = { high: 0, medium: 1, low: 2 };

    return priorityRank[first.priority] - priorityRank[second.priority] || Date.parse(first.dueAt) - Date.parse(second.dueAt);
  });
  const customerHistory = [...claims.reduce<Map<string, SupportCustomerHistoryLine>>((summary, claim) => {
    const key = claim.customerPhone || claim.customerName;
    const current = summary.get(key) ?? {
      customerName: claim.customerName,
      customerPhone: claim.customerPhone,
      lastClaimAt: claim.createdAt,
      lastReason: claim.reason,
      openCount: 0,
      totalClaims: 0,
    };

    current.totalClaims += 1;

    if (claim.status === 'open' || claim.status === 'in_review') {
      current.openCount += 1;
    }

    if (Date.parse(claim.createdAt) >= Date.parse(current.lastClaimAt)) {
      current.lastClaimAt = claim.createdAt;
      current.lastReason = claim.reason;
    }

    summary.set(key, current);
    return summary;
  }, new Map<string, SupportCustomerHistoryLine>()).values()]
    .sort((first, second) => second.openCount - first.openCount || Date.parse(second.lastClaimAt) - Date.parse(first.lastClaimAt));
  const openCases = cases.filter((supportCase) => supportCase.status === 'open' || supportCase.status === 'in_review');

  supportAreas.forEach((area) => {
    byArea[area] = byArea[area] ?? 0;
  });

  return {
    byArea,
    byReason,
    byStatus,
    cases,
    customerHistory,
    generatedAt: now.toISOString(),
    summary: {
      compensationExposure: cases
        .filter((supportCase) => supportCase.status === 'open' || supportCase.status === 'in_review')
        .reduce((total, supportCase) => total + supportCase.compensationAmount, 0),
      dueSoonCount: openCases.filter((supportCase) => supportCase.hoursToDue > 0 && supportCase.hoursToDue <= 8).length,
      highPriorityCount: cases.filter((supportCase) => supportCase.priority === 'high').length,
      openCount: openCases.length,
      overdueCount: cases.filter((supportCase) => supportCase.isOverdue).length,
      resolvedCount: byStatus.resolved,
      totalCases: cases.length,
    },
  };
};
