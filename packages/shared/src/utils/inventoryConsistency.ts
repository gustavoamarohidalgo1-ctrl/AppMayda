import type { Product } from '../types/shop';
import type { OutboxEntry } from './outbox';

export type InventoryMovementSnapshot = {
  createdAt: string;
  nextStock: number;
  productId: string;
};

export type RemoteProductSnapshot = {
  id: string;
  name: string;
  stock: number;
  updatedAt?: string;
};

export type InventoryReconciliationIssue =
  | 'missing_remote'
  | 'movement_mismatch'
  | 'pending_sync'
  | 'remote_mismatch';

export type InventoryReconciliationLine = {
  issue?: InventoryReconciliationIssue;
  lastMovementStock?: number;
  localStock: number;
  name: string;
  pendingOutboxCount: number;
  productId: string;
  remoteStock?: number;
  remoteUpdatedAt?: string;
};

export type InventoryReconciliationSummary = {
  issueCount: number;
  missingRemoteCount: number;
  movementMismatchCount: number;
  okCount: number;
  pendingSyncCount: number;
  remoteMismatchCount: number;
  total: number;
};

const pendingInventoryActions = new Set([
  'admin_product_patch',
  'admin_product_upsert',
  'admin_purchase_entry',
  'admin_stock_adjustment',
]);

const getLatestMovementByProduct = (movements: InventoryMovementSnapshot[]) => {
  return movements.reduce<Record<string, InventoryMovementSnapshot>>((latestMovements, movement) => {
    const currentMovement = latestMovements[movement.productId];

    if (!currentMovement || Date.parse(movement.createdAt) > Date.parse(currentMovement.createdAt)) {
      latestMovements[movement.productId] = movement;
    }

    return latestMovements;
  }, {});
};

const getPendingOutboxCountByProduct = (entries: OutboxEntry[]) => {
  return entries.reduce<Record<string, number>>((counts, entry) => {
    if (entry.status === 'synced' || !pendingInventoryActions.has(entry.actionType)) {
      return counts;
    }

    const payload = entry.payload && typeof entry.payload === 'object' && !Array.isArray(entry.payload)
      ? entry.payload as Record<string, unknown>
      : {};
    const productId = typeof payload.productId === 'string' ? payload.productId : entry.entityId;

    counts[productId] = (counts[productId] ?? 0) + 1;
    return counts;
  }, {});
};

export const buildInventoryReconciliation = ({
  localProducts,
  movements,
  outboxEntries,
  remoteProducts,
}: {
  localProducts: Product[];
  movements: InventoryMovementSnapshot[];
  outboxEntries: OutboxEntry[];
  remoteProducts: RemoteProductSnapshot[];
}) => {
  const remoteById = new Map(remoteProducts.map((product) => [product.id, product]));
  const latestMovementByProduct = getLatestMovementByProduct(movements);
  const pendingOutboxCountByProduct = getPendingOutboxCountByProduct(outboxEntries);

  const lines: InventoryReconciliationLine[] = localProducts.map((product) => {
    const remoteProduct = remoteById.get(product.id);
    const lastMovement = latestMovementByProduct[product.id];
    const pendingOutboxCount = pendingOutboxCountByProduct[product.id] ?? 0;
    let issue: InventoryReconciliationIssue | undefined;

    if (!remoteProduct) {
      issue = 'missing_remote';
    } else if (remoteProduct.stock !== product.stock) {
      issue = 'remote_mismatch';
    } else if (lastMovement && lastMovement.nextStock !== product.stock) {
      issue = 'movement_mismatch';
    } else if (pendingOutboxCount > 0) {
      issue = 'pending_sync';
    }

    return {
      issue,
      lastMovementStock: lastMovement?.nextStock,
      localStock: product.stock,
      name: product.name,
      pendingOutboxCount,
      productId: product.id,
      remoteStock: remoteProduct?.stock,
      remoteUpdatedAt: remoteProduct?.updatedAt,
    };
  });

  const summary: InventoryReconciliationSummary = {
    issueCount: lines.filter((line) => Boolean(line.issue)).length,
    missingRemoteCount: lines.filter((line) => line.issue === 'missing_remote').length,
    movementMismatchCount: lines.filter((line) => line.issue === 'movement_mismatch').length,
    okCount: lines.filter((line) => !line.issue).length,
    pendingSyncCount: lines.filter((line) => line.issue === 'pending_sync').length,
    remoteMismatchCount: lines.filter((line) => line.issue === 'remote_mismatch').length,
    total: lines.length,
  };

  return {
    lines,
    summary,
  };
};
