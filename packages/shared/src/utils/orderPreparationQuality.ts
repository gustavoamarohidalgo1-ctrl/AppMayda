import type { AdminOrder } from '../services/adminOrderService';
import type { OrderClaim } from './orderClaims';

export type OrderPreparationChecklist = {
  paymentConfirmed: boolean;
  productsConfirmed: boolean;
  quantitiesConfirmed: boolean;
};

export type OrderPreparationRecord = {
  checklist: OrderPreparationChecklist;
  createdAt: string;
  id: string;
  orderId: string;
  photoUri?: string;
  preparedBy: string;
  updatedAt: string;
};

export type SaveOrderPreparationInput = {
  checklist: OrderPreparationChecklist;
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
  preparedCount: number;
  readyToPrepareCount: number;
};

const qualityClaimReasons = new Set<OrderClaim['reason']>([
  'damaged_product',
  'missing_item',
  'wrong_product',
]);

export const emptyPreparationChecklist = (): OrderPreparationChecklist => ({
  paymentConfirmed: false,
  productsConfirmed: false,
  quantitiesConfirmed: false,
});

export const isPreparationChecklistComplete = (checklist?: OrderPreparationChecklist) =>
  Boolean(checklist?.paymentConfirmed && checklist.productsConfirmed && checklist.quantitiesConfirmed);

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
    checklist: input.checklist,
    createdAt: previousRecord?.createdAt ?? timestamp,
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
    preparedCount: completePreparations.length,
    readyToPrepareCount: orders.filter(isOrderReadyForPreparationChecklist).length,
  };
};
