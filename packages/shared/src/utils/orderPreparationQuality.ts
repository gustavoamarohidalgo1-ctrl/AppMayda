import type {
  AdminOrder,
  AdminOrderCourierHistoryEvent,
  AdminOrderStatusHistoryEvent,
} from '../services/adminOrderService';
import type { OrderClaim } from './orderClaims';

export type OrderPreparationChecklist = {
  missingProductsConfirmed?: boolean;
  paymentConfirmed: boolean;
  productLines?: OrderPreparationLineChecklist[];
  productsConfirmed: boolean;
  quantitiesConfirmed: boolean;
  substitutionsApproved?: boolean;
};

export type OrderPreparationLineChecklist = {
  checkedQuantity: number;
  confirmed: boolean;
  expectedQuantity: number;
  missingQuantity: number;
  productId: string;
  productName: string;
  scannedCode?: string;
  substitutedWith?: string;
};

export type OrderPreparationRecord = {
  checklist: OrderPreparationChecklist;
  createdAt: string;
  deliveryEvidenceAt?: string;
  deliveryEvidenceUri?: string;
  id: string;
  orderId: string;
  photoUri?: string;
  preparedBy: string;
  updatedAt: string;
};

export type SaveOrderPreparationInput = {
  checklist: OrderPreparationChecklist;
  deliveryEvidenceUri?: string;
  orderId: string;
  photoUri?: string;
  preparedBy?: string;
};

export type PreparationQualityLine = {
  errorCount: number;
  errorRate: number;
  key: string;
  label: string;
  preparedCount: number;
};

export type PreparationQualityReport = {
  byPreparer: PreparationQualityLine[];
  byProduct: PreparationQualityLine[];
  errorCount: number;
  missingProductCount: number;
  photoCoverageRate: number;
  preparedCount: number;
  readyToPrepareCount: number;
  substitutionCount: number;
};

export type PickPackDispatchStage = 'blocked' | 'delivered' | 'dispatch' | 'pack' | 'pick';

export type PickPackDispatchLine = {
  actionLabel: string;
  blocker?: string;
  customerName: string;
  deliveryEvidenceUri?: string;
  dueAt: string;
  hasDeliveryEvidence: boolean;
  hasPreparationEvidence: boolean;
  id: string;
  isOverdue: boolean;
  issueCount: number;
  itemCount: number;
  missingQuantity: number;
  minutesToDue: number;
  orderId: string;
  preparedAt?: string;
  productCount: number;
  responsible: string;
  stage: PickPackDispatchStage;
  stageLabel: string;
  status: AdminOrder['status'];
  storeId?: string;
  substitutionCount: number;
  unitCount: number;
};

export type PickPackDispatchReport = {
  lines: PickPackDispatchLine[];
  queues: Record<PickPackDispatchStage, PickPackDispatchLine[]>;
  summary: {
    blockedCount: number;
    deliveredCount: number;
    deliveryEvidenceCount: number;
    dispatchCount: number;
    missingQuantity: number;
    overdueCount: number;
    packCount: number;
    pickCount: number;
    preparationEvidenceCount: number;
    substitutionCount: number;
    totalOpen: number;
  };
};

const qualityClaimReasons = new Set<OrderClaim['reason']>([
  'damaged_product',
  'missing_item',
  'wrong_product',
]);
const MS_PER_MINUTE = 60 * 1000;

export const emptyPreparationChecklist = (): OrderPreparationChecklist => ({
  missingProductsConfirmed: false,
  paymentConfirmed: false,
  productLines: [],
  productsConfirmed: false,
  quantitiesConfirmed: false,
  substitutionsApproved: false,
});

export const createPreparationChecklistFromOrder = (
  order: Pick<AdminOrder, 'items'>,
  previousChecklist?: OrderPreparationChecklist,
): OrderPreparationChecklist => {
  const previousLineByProduct = new Map(
    (previousChecklist?.productLines ?? []).map((line) => [line.productId, line]),
  );
  const productLines = order.items.map<OrderPreparationLineChecklist>((item) => {
    const previousLine = previousLineByProduct.get(item.productId);
    const expectedQuantity = Math.max(0, item.quantity);

    return {
      checkedQuantity: previousLine?.checkedQuantity ?? (previousLine?.confirmed ? expectedQuantity : 0),
      confirmed: previousLine?.confirmed ?? false,
      expectedQuantity,
      missingQuantity: previousLine?.missingQuantity ?? 0,
      productId: item.productId,
      productName: item.productName,
      scannedCode: previousLine?.scannedCode,
      substitutedWith: previousLine?.substitutedWith,
    };
  });

  return {
    ...emptyPreparationChecklist(),
    ...previousChecklist,
    productLines,
  };
};

const arePreparationProductLinesComplete = (checklist?: OrderPreparationChecklist) => {
  const productLines = checklist?.productLines ?? [];

  if (productLines.length === 0) {
    return true;
  }

  return productLines.every((line) =>
    line.confirmed &&
    line.checkedQuantity >= line.expectedQuantity &&
    line.missingQuantity === 0,
  );
};

const hasPreparationExceptions = (checklist?: OrderPreparationChecklist) =>
  (checklist?.productLines ?? []).some((line) => line.missingQuantity > 0 || Boolean(line.substitutedWith?.trim()));

export const isPreparationChecklistComplete = (checklist?: OrderPreparationChecklist) =>
  Boolean(
    checklist?.paymentConfirmed &&
    checklist.productsConfirmed &&
    checklist.quantitiesConfirmed &&
    arePreparationProductLinesComplete(checklist) &&
    (!hasPreparationExceptions(checklist) || (checklist.missingProductsConfirmed && checklist.substitutionsApproved)),
  );

export const createOrderPreparationRecord = ({
  input,
  now = new Date(),
  previousRecord,
}: {
  input: SaveOrderPreparationInput;
  now?: Date;
  previousRecord?: OrderPreparationRecord;
}): OrderPreparationRecord => {
  const timestamp = now.toISOString();
  const preparedBy = input.preparedBy?.trim() || previousRecord?.preparedBy || 'admin-local';

  return {
    checklist: {
      ...emptyPreparationChecklist(),
      ...previousRecord?.checklist,
      ...input.checklist,
    },
    createdAt: previousRecord?.createdAt ?? timestamp,
    deliveryEvidenceAt: input.deliveryEvidenceUri?.trim() ? timestamp : previousRecord?.deliveryEvidenceAt,
    deliveryEvidenceUri: input.deliveryEvidenceUri?.trim() || previousRecord?.deliveryEvidenceUri,
    id: previousRecord?.id ?? `prep-${input.orderId}-${Date.parse(timestamp) || Date.now()}`,
    orderId: input.orderId,
    photoUri: input.photoUri?.trim() || previousRecord?.photoUri,
    preparedBy,
    updatedAt: timestamp,
  };
};

export const getLatestPreparationForOrder = (
  records: OrderPreparationRecord[],
  orderId: string,
) =>
  records
    .filter((record) => record.orderId === orderId)
    .sort((first, second) => Date.parse(second.updatedAt) - Date.parse(first.updatedAt))[0];

export const isOrderReadyForPreparationChecklist = (order: AdminOrder) =>
  order.status === 'pending' || order.status === 'confirmed';

export const isOrderPreparedForReady = (
  records: OrderPreparationRecord[],
  orderId: string,
) => isPreparationChecklistComplete(getLatestPreparationForOrder(records, orderId)?.checklist);

const pickPackDispatchStageLabels: Record<PickPackDispatchStage, string> = {
  blocked: 'Bloqueado',
  delivered: 'Entregado',
  dispatch: 'Despacho',
  pack: 'Pack',
  pick: 'Pick',
};

const getPickPackDispatchDueAt = (
  order: AdminOrder,
  stage: PickPackDispatchStage,
  preparation?: OrderPreparationRecord,
) => {
  if (stage === 'dispatch' && order.estimatedDeliveryAt) {
    return order.estimatedDeliveryAt;
  }

  const baseTime = Date.parse(preparation?.createdAt ?? order.createdAt);
  const safeBaseTime = Number.isNaN(baseTime) ? Date.now() : baseTime;
  const targetMinutes =
    stage === 'dispatch'
      ? order.deliveryMethod === 'delivery' ? 120 : 75
      : order.deliveryMethod === 'delivery' ? 75 : 45;

  return new Date(safeBaseTime + targetMinutes * MS_PER_MINUTE).toISOString();
};

const getPickPackDispatchStage = ({
  claims,
  order,
  preparation,
}: {
  claims: OrderClaim[];
  order: AdminOrder;
  preparation?: OrderPreparationRecord;
}): { blocker?: string; stage: PickPackDispatchStage } => {
  if (order.status === 'delivered') {
    return { stage: 'delivered' };
  }

  if (order.status === 'cancelled') {
    return { blocker: 'Pedido cancelado.', stage: 'blocked' };
  }

  if (order.paymentStatus === 'rejected' || order.paymentStatus === 'refunded') {
    return { blocker: `Pago ${order.paymentStatus}.`, stage: 'blocked' };
  }

  const productLines = preparation?.checklist.productLines ?? [];
  const missingQuantity = productLines.reduce((total, line) => total + Math.max(0, line.missingQuantity), 0);
  const hasSubstitution = productLines.some((line) => Boolean(line.substitutedWith?.trim()));
  const openClaim = claims.find((claim) => claim.status === 'open' || claim.status === 'in_review');

  if (openClaim) {
    return { blocker: `Reclamo abierto: ${openClaim.reason}.`, stage: 'blocked' };
  }

  if (
    (missingQuantity > 0 && !preparation?.checklist.missingProductsConfirmed) ||
    (hasSubstitution && !preparation?.checklist.substitutionsApproved)
  ) {
    return { blocker: 'Faltantes o sustituciones sin aprobar.', stage: 'blocked' };
  }

  if (order.status === 'ready') {
    return { stage: 'dispatch' };
  }

  if (!preparation?.checklist.productsConfirmed || !preparation.checklist.quantitiesConfirmed) {
    return { stage: 'pick' };
  }

  if (!isPreparationChecklistComplete(preparation.checklist) || !preparation.photoUri) {
    return { stage: 'pack' };
  }

  return { stage: 'dispatch' };
};

const sortPickPackDispatchLines = (lines: PickPackDispatchLine[]) =>
  [...lines].sort((first, second) => {
    if (first.isOverdue !== second.isOverdue) {
      return first.isOverdue ? -1 : 1;
    }

    return Date.parse(first.dueAt) - Date.parse(second.dueAt) || first.orderId.localeCompare(second.orderId);
  });

export const buildPickPackDispatchReport = ({
  claims = [],
  courierHistory = [],
  now = new Date(),
  orders,
  preparations,
  statusHistory = [],
}: {
  claims?: OrderClaim[];
  courierHistory?: AdminOrderCourierHistoryEvent[];
  now?: Date;
  orders: AdminOrder[];
  preparations: OrderPreparationRecord[];
  statusHistory?: AdminOrderStatusHistoryEvent[];
}): PickPackDispatchReport => {
  const preparationByOrderId = new Map<string, OrderPreparationRecord>();
  const claimsByOrderId = claims.reduce<Record<string, OrderClaim[]>>((groupedClaims, claim) => {
    groupedClaims[claim.orderId] = [...(groupedClaims[claim.orderId] ?? []), claim];
    return groupedClaims;
  }, {});
  const courierEventsByOrderId = courierHistory.reduce<Record<string, AdminOrderCourierHistoryEvent[]>>((groupedEvents, event) => {
    groupedEvents[event.orderId] = [...(groupedEvents[event.orderId] ?? []), event];
    return groupedEvents;
  }, {});
  const statusEventsByOrderId = statusHistory.reduce<Record<string, AdminOrderStatusHistoryEvent[]>>((groupedEvents, event) => {
    groupedEvents[event.orderId] = [...(groupedEvents[event.orderId] ?? []), event];
    return groupedEvents;
  }, {});

  preparations.forEach((preparation) => {
    const current = preparationByOrderId.get(preparation.orderId);

    if (!current || Date.parse(preparation.updatedAt) > Date.parse(current.updatedAt)) {
      preparationByOrderId.set(preparation.orderId, preparation);
    }
  });

  const lines = orders
    .filter((order) => order.status !== 'cancelled' || claimsByOrderId[order.id]?.length)
    .map((order): PickPackDispatchLine => {
      const preparation = preparationByOrderId.get(order.id);
      const orderClaims = claimsByOrderId[order.id] ?? [];
      const productLines = createPreparationChecklistFromOrder(order, preparation?.checklist).productLines ?? [];
      const missingQuantity = productLines.reduce((total, line) => total + Math.max(0, line.missingQuantity), 0);
      const substitutionCount = productLines.filter((line) => Boolean(line.substitutedWith?.trim())).length;
      const { blocker, stage } = getPickPackDispatchStage({ claims: orderClaims, order, preparation });
      const dueAt = getPickPackDispatchDueAt(order, stage, preparation);
      const minutesToDue = Math.floor((Date.parse(dueAt) - now.getTime()) / MS_PER_MINUTE);
      const courierEvents = courierEventsByOrderId[order.id] ?? [];
      const statusEvents = statusEventsByOrderId[order.id] ?? [];
      const deliveredEvent = statusEvents.find((event) => event.nextStatus === 'delivered');
      const responsible =
        stage === 'dispatch'
          ? order.courierEmail ?? courierEvents[0]?.nextCourierEmail ?? 'Sin repartidor'
          : preparation?.preparedBy ?? 'Sin preparador';

      return {
        actionLabel:
          stage === 'pick'
            ? 'Picking'
            : stage === 'pack'
              ? 'Packing'
              : stage === 'dispatch'
                ? 'Despachar'
                : stage === 'delivered'
                  ? 'Auditar'
                  : 'Resolver',
        blocker,
        customerName: order.customerName,
        deliveryEvidenceUri: preparation?.deliveryEvidenceUri,
        dueAt,
        hasDeliveryEvidence: Boolean(preparation?.deliveryEvidenceUri || deliveredEvent),
        hasPreparationEvidence: Boolean(preparation?.photoUri),
        id: `pick-pack-dispatch-${order.id}`,
        isOverdue: stage !== 'delivered' && minutesToDue < 0,
        issueCount: orderClaims.filter((claim) => claim.status === 'open' || claim.status === 'in_review').length,
        itemCount: order.items.length,
        missingQuantity,
        minutesToDue,
        orderId: order.id,
        preparedAt: preparation?.updatedAt,
        productCount: productLines.filter((line) => line.confirmed).length,
        responsible,
        stage,
        stageLabel: pickPackDispatchStageLabels[stage],
        status: order.status,
        storeId: order.storeId,
        substitutionCount,
        unitCount: order.items.reduce((total, item) => total + Math.max(0, item.quantity), 0),
      };
    });
  const queues: Record<PickPackDispatchStage, PickPackDispatchLine[]> = {
    blocked: [],
    delivered: [],
    dispatch: [],
    pack: [],
    pick: [],
  };

  lines.forEach((line) => {
    queues[line.stage].push(line);
  });

  Object.keys(queues).forEach((stage) => {
    queues[stage as PickPackDispatchStage] = sortPickPackDispatchLines(queues[stage as PickPackDispatchStage]);
  });

  const sortedLines = sortPickPackDispatchLines(lines);

  return {
    lines: sortedLines,
    queues,
    summary: {
      blockedCount: queues.blocked.length,
      deliveredCount: queues.delivered.length,
      deliveryEvidenceCount: lines.filter((line) => line.hasDeliveryEvidence).length,
      dispatchCount: queues.dispatch.length,
      missingQuantity: lines.reduce((total, line) => total + line.missingQuantity, 0),
      overdueCount: lines.filter((line) => line.isOverdue).length,
      packCount: queues.pack.length,
      pickCount: queues.pick.length,
      preparationEvidenceCount: lines.filter((line) => line.hasPreparationEvidence).length,
      substitutionCount: lines.reduce((total, line) => total + line.substitutionCount, 0),
      totalOpen: lines.filter((line) => line.stage !== 'delivered').length,
    },
  };
};

const incrementLine = (
  map: Map<string, PreparationQualityLine>,
  key: string,
  label: string,
  field: 'errorCount' | 'preparedCount',
  count = 1,
) => {
  const current = map.get(key) ?? {
    errorCount: 0,
    errorRate: 0,
    key,
    label,
    preparedCount: 0,
  };

  map.set(key, {
    ...current,
    [field]: current[field] + count,
  });
};

const finalizeLines = (map: Map<string, PreparationQualityLine>) =>
  [...map.values()]
    .map((line) => ({
      ...line,
      errorRate: line.preparedCount > 0 ? line.errorCount / line.preparedCount : line.errorCount > 0 ? 1 : 0,
    }))
    .sort((first, second) =>
      second.errorCount - first.errorCount ||
      second.preparedCount - first.preparedCount ||
      first.label.localeCompare(second.label),
    );

export const buildPreparationQualityReport = ({
  claims,
  orders,
  preparations,
}: {
  claims: OrderClaim[];
  orders: AdminOrder[];
  preparations: OrderPreparationRecord[];
}): PreparationQualityReport => {
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const preparationByOrderId = new Map<string, OrderPreparationRecord>();
  const byPreparer = new Map<string, PreparationQualityLine>();
  const byProduct = new Map<string, PreparationQualityLine>();
  const completePreparations = preparations.filter((record) => isPreparationChecklistComplete(record.checklist));
  const qualityClaims = claims.filter((claim) => qualityClaimReasons.has(claim.reason));
  const missingProductCount = preparations.reduce(
    (total, preparation) =>
      total + (preparation.checklist.productLines ?? []).reduce((lineTotal, line) => lineTotal + Math.max(0, line.missingQuantity), 0),
    0,
  );
  const substitutionCount = preparations.reduce(
    (total, preparation) =>
      total + (preparation.checklist.productLines ?? []).filter((line) => Boolean(line.substitutedWith?.trim())).length,
    0,
  );

  completePreparations.forEach((preparation) => {
    preparationByOrderId.set(preparation.orderId, preparation);
    incrementLine(byPreparer, preparation.preparedBy, preparation.preparedBy, 'preparedCount');

    orderById.get(preparation.orderId)?.items.forEach((item) => {
      incrementLine(byProduct, item.productId, item.productName, 'preparedCount', item.quantity);
    });
  });

  qualityClaims.forEach((claim) => {
    const preparation = preparationByOrderId.get(claim.orderId);
    const preparerKey = preparation?.preparedBy ?? 'sin-preparador';

    incrementLine(byPreparer, preparerKey, preparation?.preparedBy ?? 'Sin preparador', 'errorCount');
    orderById.get(claim.orderId)?.items.forEach((item) => {
      incrementLine(byProduct, item.productId, item.productName, 'errorCount', item.quantity);
    });
  });

  return {
    byPreparer: finalizeLines(byPreparer),
    byProduct: finalizeLines(byProduct),
    errorCount: qualityClaims.length,
    missingProductCount,
    photoCoverageRate: completePreparations.length > 0
      ? completePreparations.filter((preparation) => Boolean(preparation.photoUri)).length / completePreparations.length
      : 0,
    preparedCount: completePreparations.length,
    readyToPrepareCount: orders.filter(isOrderReadyForPreparationChecklist).length,
    substitutionCount,
  };
};
