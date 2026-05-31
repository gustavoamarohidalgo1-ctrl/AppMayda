import { syncStockAdjustmentRpc } from '../utils/adminRpcSync';
import { normalizeStoreId } from '../utils/multiStore';
import { upsertOutboxEntry } from './outboxService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

const STOCK_MOVEMENTS_KEY = '@appmayda/stock-movements';

export type StockMovementType = 'entry' | 'adjustment' | 'sale' | 'restore';

export type StockMovement = {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  previousStock: number;
  nextStock: number;
  storeId?: string;
  type: StockMovementType;
  reason: string;
  createdAt: string;
};

type SupabaseStockMovement = {
  created_at: string;
  id: string;
  movement_type: StockMovementType;
  next_stock: number;
  previous_stock: number;
  product_id: string | null;
  product_name: string;
  quantity: number;
  reason: string;
  store_id?: string | null;
};

type RecordStockMovementOptions = {
  syncRemote?: boolean;
};

const fromSupabaseStockMovement = (movement: SupabaseStockMovement): StockMovement => ({
  createdAt: movement.created_at,
  id: movement.id,
  nextStock: movement.next_stock,
  previousStock: movement.previous_stock,
  productId: movement.product_id ?? '',
  productName: movement.product_name,
  quantity: movement.quantity,
  reason: movement.reason,
  storeId: normalizeStoreId(movement.store_id),
  type: movement.movement_type,
});

const toSupabaseStockMovement = (movement: StockMovement) => ({
  created_at: movement.createdAt,
  movement_type: movement.type,
  next_stock: movement.nextStock,
  previous_stock: movement.previousStock,
  product_id: movement.productId || null,
  product_name: movement.productName,
  quantity: movement.quantity,
  reason: movement.reason,
  store_id: normalizeStoreId(movement.storeId),
});

export const loadStockMovements = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseStockMovement[]>(
        'stock_movements?select=*&order=created_at.desc&limit=80',
      );
      const remoteMovements = rows.map(fromSupabaseStockMovement);
      await saveStockMovements(remoteMovements);
      return remoteMovements;
    } catch {
      // Local movements keep the admin useful while Supabase permissions are being configured.
    }
  }

  const movements = await readJsonStorage<StockMovement[]>(STOCK_MOVEMENTS_KEY, []);

  return movements.map((movement) => ({
    ...movement,
    storeId: normalizeStoreId(movement.storeId),
  }));
};

export const saveStockMovements = async (movements: StockMovement[]) => {
  await writeJsonStorage(STOCK_MOVEMENTS_KEY, movements.slice(0, 80));
};

export const recordStockMovement = async (
  movement: Omit<StockMovement, 'id' | 'createdAt'>,
  options: RecordStockMovementOptions = {},
) => {
  const currentMovements = await loadStockMovements();
  const nextMovement: StockMovement = {
    ...movement,
    id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };

  await saveStockMovements([nextMovement, ...currentMovements]);

  if (options.syncRemote !== false && isSupabaseConfigured()) {
    await supabaseFetch('stock_movements', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: toSupabaseStockMovement(nextMovement),
    }).catch(() => undefined);
  }

  return nextMovement;
};

export const syncAdminStockAdjustment = async ({
  productId,
  productName,
  quantityDelta,
  reason,
  storeId,
}: {
  productId: string;
  productName: string;
  quantityDelta: number;
  reason: string;
  storeId?: string;
}) => {
  await syncStockAdjustmentRpc(
    {
      productId,
      productName,
      quantityDelta,
      reason,
      storeId,
    },
    {
      enqueueOutbox: upsertOutboxEntry,
      isSupabaseConfigured,
      recordSyncEvent: appendSyncEvent,
      rpcFetch: supabaseFetch,
    },
  );
};
