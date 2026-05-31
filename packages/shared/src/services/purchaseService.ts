import {
  normalizePurchaseEntry,
  sortPurchaseEntries,
  type PurchaseEntry,
} from '../utils/purchasePlanning';
import { normalizeStoreId } from '../utils/multiStore';
import { getReadableSyncError } from '../utils/syncCenter';
import { upsertOutboxEntry } from './outboxService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

export type {
  ProductSupplierSummary,
  PurchaseCostComparison,
  PurchaseEntry,
  PurchaseEntryStatus,
} from '../utils/purchasePlanning';
export {
  buildProductSupplierSummaries,
  createPendingPurchaseOrder,
  createPurchaseEntry,
  getPurchaseCostComparison,
  getPurchaseEntriesForProduct,
  markPurchaseEntryReceived,
} from '../utils/purchasePlanning';

const PURCHASES_STORAGE_KEY = '@appmayda/purchase-entries';

export const loadPurchaseEntries = async () =>
  sortPurchaseEntries(
    (await readJsonStorage<PurchaseEntry[]>(PURCHASES_STORAGE_KEY, [])).map(normalizePurchaseEntry),
  );

export const savePurchaseEntries = async (entries: PurchaseEntry[]) => {
  const nextEntries = sortPurchaseEntries(entries.map(normalizePurchaseEntry)).slice(0, 160);

  await writeJsonStorage(PURCHASES_STORAGE_KEY, nextEntries);
  return nextEntries;
};

export const savePurchaseEntry = async (entry: PurchaseEntry) => {
  const currentEntries = await loadPurchaseEntries();
  const normalizedEntry = normalizePurchaseEntry(entry);
  const nextEntries = [
    normalizedEntry,
    ...currentEntries.filter((currentEntry) => currentEntry.id !== normalizedEntry.id),
  ].slice(0, 160);

  await writeJsonStorage(PURCHASES_STORAGE_KEY, nextEntries);

  if (normalizedEntry.status !== 'received' || !isSupabaseConfigured()) {
    return normalizedEntry;
  }

  try {
    await supabaseFetch('rpc/record_purchase_restock', {
      method: 'POST',
      body: {
        purchase_input: {
          client_action_id: normalizedEntry.clientActionId,
          created_at: normalizedEntry.receivedAt ?? normalizedEntry.createdAt,
          id: normalizedEntry.id,
          note: normalizedEntry.note ?? null,
          product_id: normalizedEntry.productId,
          product_name: normalizedEntry.productName,
          quantity: normalizedEntry.quantity,
          store_id: normalizeStoreId(normalizedEntry.storeId),
          supplier_name: normalizedEntry.supplierName,
          unit_cost: normalizedEntry.unitCost,
        },
      },
    });
  } catch (error) {
    const syncError = getReadableSyncError(error);

    await upsertOutboxEntry({
      actionType: 'admin_purchase_entry',
      entityId: normalizedEntry.id,
      payload: normalizedEntry,
      priority: 'normal',
    }).catch(() => undefined);
    await appendSyncEvent({
      detail: syncError,
      domain: 'admin-orders',
      entityId: normalizedEntry.id,
      level: 'warning',
      message: `Compra ${normalizedEntry.productName} quedo pendiente.`,
    }).catch(() => undefined);
  }

  return normalizedEntry;
};
