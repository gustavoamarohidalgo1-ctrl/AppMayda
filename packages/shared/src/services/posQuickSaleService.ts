import {
  completePosQuickSale,
  type PosQuickSaleDraft,
  type PosQuickSaleReceipt,
  type PosQuickSaleResult,
} from '../utils/posQuickSale';
import { normalizeStoreId } from '../utils/multiStore';
import type { AdminOrder } from './adminOrderService';
import { saveAdminOrders } from './adminOrderService';
import { recordStockMovement, type StockMovement } from './inventoryService';
import { saveProducts } from './productService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import type { Product } from '../types/shop';

const POS_RECEIPTS_STORAGE_KEY = '@appmayda/pos-receipts';

type SupabasePosReceiptRow = {
  cashier_email: string;
  change_due: number;
  id: string;
  item_count: number;
  lines: PosQuickSaleReceipt['lines'];
  order_id: string;
  paid_amount: number;
  payment_method: PosQuickSaleReceipt['paymentMethod'];
  receipt_number: string;
  sold_at: string;
  store_id?: string | null;
  subtotal: number;
  total: number;
};

const fromSupabaseReceiptRow = (row: SupabasePosReceiptRow): PosQuickSaleReceipt => ({
  cashierEmail: row.cashier_email,
  changeDue: Number(row.change_due),
  id: row.id,
  itemCount: row.item_count,
  lines: row.lines,
  orderId: row.order_id,
  paidAmount: Number(row.paid_amount),
  paymentMethod: row.payment_method,
  receiptNumber: row.receipt_number,
  soldAt: row.sold_at,
  storeId: normalizeStoreId(row.store_id),
  subtotal: Number(row.subtotal),
  total: Number(row.total),
});

const toSupabaseReceiptRow = (receipt: PosQuickSaleReceipt): SupabasePosReceiptRow => ({
  cashier_email: receipt.cashierEmail,
  change_due: receipt.changeDue,
  id: receipt.id,
  item_count: receipt.itemCount,
  lines: receipt.lines,
  order_id: receipt.orderId,
  paid_amount: receipt.paidAmount,
  payment_method: receipt.paymentMethod,
  receipt_number: receipt.receiptNumber,
  sold_at: receipt.soldAt,
  store_id: normalizeStoreId(receipt.storeId),
  subtotal: receipt.subtotal,
  total: receipt.total,
});

export const loadPosReceipts = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabasePosReceiptRow[]>(
        'pos_receipts?select=*&order=sold_at.desc&limit=120',
      );
      const receipts = rows.map(fromSupabaseReceiptRow);
      await writeJsonStorage(POS_RECEIPTS_STORAGE_KEY, receipts).catch(() => undefined);
      return receipts;
    } catch {
      // Local receipts keep POS usable while Supabase policies are being applied.
    }
  }

  return readJsonStorage<PosQuickSaleReceipt[]>(POS_RECEIPTS_STORAGE_KEY, []);
};

export const savePosReceipt = async (receipt: PosQuickSaleReceipt) => {
  const currentReceipts = await loadPosReceipts();
  const nextReceipts = [
    receipt,
    ...currentReceipts.filter((currentReceipt) => currentReceipt.id !== receipt.id),
  ].slice(0, 120);

  await writeJsonStorage(POS_RECEIPTS_STORAGE_KEY, nextReceipts);

  if (isSupabaseConfigured()) {
    await supabaseFetch('pos_receipts?on_conflict=id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: toSupabaseReceiptRow(receipt),
    }).catch(() => undefined);
  }

  return receipt;
};

export const completeAndPersistPosQuickSale = async ({
  cashierEmail,
  draft,
  orders,
  products,
}: {
  cashierEmail: string;
  draft: PosQuickSaleDraft;
  orders: AdminOrder[];
  products: Product[];
}): Promise<PosQuickSaleResult> => {
  const result = completePosQuickSale({
    cashierEmail,
    draft,
    products,
  });
  const nextOrders = [result.order, ...orders.filter((order) => order.id !== result.order.id)];

  await saveProducts(result.nextProducts, { syncRemote: false });
  await saveAdminOrders(nextOrders);

  const storedMovements: StockMovement[] = [];
  for (const movement of result.stockMovements) {
    const savedMovement = await recordStockMovement({
      nextStock: movement.nextStock,
      previousStock: movement.previousStock,
      productId: movement.productId,
      productName: movement.productName,
      quantity: movement.quantity,
      reason: movement.reason,
      storeId: movement.storeId,
      type: movement.type,
    }, { syncRemote: false });
    storedMovements.push(savedMovement);
  }

  await savePosReceipt(result.receipt);

  return {
    ...result,
    stockMovements: storedMovements,
  };
};
