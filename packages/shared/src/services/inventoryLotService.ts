import {
  normalizeInventoryLot,
  type InventoryLot,
} from '../utils/inventoryLotWorkflow';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const INVENTORY_LOTS_STORAGE_KEY = '@appmayda/inventory-lots';

type SupabaseInventoryLot = {
  client_action_id?: string | null;
  created_at: string;
  expires_at: string;
  id: string;
  lot_code: string;
  product_id: string;
  product_name: string;
  received_at: string;
  received_by?: string | null;
  received_quantity: number;
  remaining_quantity: number;
  sale_allocations?: unknown;
  status: InventoryLot['status'];
  store_id?: string | null;
  supplier_name: string;
  unit_cost: number;
  waste_reason?: string | null;
  wasted_at?: string | null;
  wasted_by?: string | null;
  wasted_quantity?: number | null;
};

const fromSupabaseInventoryLot = (lot: SupabaseInventoryLot): InventoryLot =>
  normalizeInventoryLot({
    clientActionId: lot.client_action_id ?? '',
    createdAt: lot.created_at,
    expiresAt: lot.expires_at,
    id: lot.id,
    lotCode: lot.lot_code,
    productId: lot.product_id,
    productName: lot.product_name,
    receivedAt: lot.received_at,
    receivedBy: lot.received_by ?? undefined,
    receivedQuantity: lot.received_quantity,
    remainingQuantity: lot.remaining_quantity,
    saleAllocations: Array.isArray(lot.sale_allocations) ? lot.sale_allocations as InventoryLot['saleAllocations'] : [],
    status: lot.status,
    storeId: normalizeStoreId(lot.store_id),
    supplierName: lot.supplier_name,
    unitCost: lot.unit_cost,
    wasteReason: lot.waste_reason ?? undefined,
    wastedAt: lot.wasted_at ?? undefined,
    wastedBy: lot.wasted_by ?? undefined,
    wastedQuantity: lot.wasted_quantity ?? undefined,
  });

const toSupabaseInventoryLot = (lot: InventoryLot) => ({
  client_action_id: lot.clientActionId,
  created_at: lot.createdAt,
  expires_at: lot.expiresAt,
  id: lot.id,
  lot_code: lot.lotCode,
  product_id: lot.productId,
  product_name: lot.productName,
  received_at: lot.receivedAt,
  received_by: lot.receivedBy ?? null,
  received_quantity: lot.receivedQuantity,
  remaining_quantity: lot.remainingQuantity,
  sale_allocations: lot.saleAllocations ?? [],
  status: lot.status,
  store_id: normalizeStoreId(lot.storeId),
  supplier_name: lot.supplierName,
  unit_cost: lot.unitCost,
  waste_reason: lot.wasteReason ?? null,
  wasted_at: lot.wastedAt ?? null,
  wasted_by: lot.wastedBy ?? null,
  wasted_quantity: lot.wastedQuantity ?? 0,
});

export const saveInventoryLots = async (lots: InventoryLot[]) => {
  const normalizedLots = lots.map(normalizeInventoryLot).slice(0, 500);

  await writeJsonStorage(INVENTORY_LOTS_STORAGE_KEY, normalizedLots);
  return normalizedLots;
};

export const loadInventoryLots = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseInventoryLot[]>(
        'inventory_lots?select=*&order=expires_at.asc,received_at.asc&limit=500',
      );
      const remoteLots = rows.map(fromSupabaseInventoryLot);

      await saveInventoryLots(remoteLots);
      return remoteLots;
    } catch {
      // Local lots remain available while Supabase schema/permissions are being configured.
    }
  }

  const lots = await readJsonStorage<InventoryLot[]>(INVENTORY_LOTS_STORAGE_KEY, []);

  return lots.map(normalizeInventoryLot);
};

export const saveInventoryLot = async (lot: InventoryLot) => {
  const normalizedLot = normalizeInventoryLot(lot);
  const currentLots = await loadInventoryLots();
  const nextLots = [
    normalizedLot,
    ...currentLots.filter((currentLot) => currentLot.id !== normalizedLot.id),
  ];

  await saveInventoryLots(nextLots);

  if (isSupabaseConfigured()) {
    await supabaseFetch('inventory_lots', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: toSupabaseInventoryLot(normalizedLot),
    }).catch(() => undefined);
  }

  return normalizedLot;
};
