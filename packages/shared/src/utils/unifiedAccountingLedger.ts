import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { Product } from '../types/shop';
import type { OperatingExpense } from './accounting';
import { createBusinessDateKey } from './cashClose';
import { normalizeStoreId } from './multiStore';
import type { PurchaseEntry } from './purchasePlanning';

export type UnifiedLedgerAccount =
  | 'accounts_payable'
  | 'accounts_receivable'
  | 'cash'
  | 'cash_difference'
  | 'digital_wallet'
  | 'expenses'
  | 'inventory'
  | 'refunds'
  | 'sales_revenue'
  | 'shrinkage';

export type UnifiedLedgerDirection = 'credit' | 'debit';

export type UnifiedLedgerSource =
  | 'cash_closure'
  | 'expense'
  | 'order'
  | 'purchase'
  | 'refund'
  | 'stock_movement';

export type UnifiedLedgerEntry = {
  account: UnifiedLedgerAccount;
  amount: number;
  businessDate: string;
  detail: string;
  direction: UnifiedLedgerDirection;
  id: string;
  source: UnifiedLedgerSource;
  sourceId: string;
  storeId: string;
  title: string;
};

export type UnifiedAccountingLedgerReport = {
  entries: UnifiedLedgerEntry[];
  generatedAt: string;
  summary: {
    creditTotal: number;
    debitTotal: number;
    expenseTotal: number;
    refundTotal: number;
    saleTotal: number;
    shrinkageTotal: number;
    totalEntries: number;
    unbalancedAmount: number;
  };
  totalsByAccount: Array<{
    account: UnifiedLedgerAccount;
    credit: number;
    debit: number;
    net: number;
  }>;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getBusinessDate = (value: string | undefined) => {
  const timestamp = Date.parse(value ?? '');

  return createBusinessDateKey(Number.isNaN(timestamp) ? new Date() : new Date(timestamp));
};

const getOrderPaymentAccount = (order: Pick<AdminOrder, 'paymentMethod' | 'paymentStatus'>): UnifiedLedgerAccount => {
  if (order.paymentStatus !== 'verified' && order.paymentStatus !== 'refunded') {
    return 'accounts_receivable';
  }

  return order.paymentMethod === 'Efectivo' ? 'cash' : 'digital_wallet';
};

const createEntry = ({
  account,
  amount,
  businessDate,
  detail,
  direction,
  source,
  sourceId,
  storeId,
  title,
}: Omit<UnifiedLedgerEntry, 'amount' | 'id'> & { amount: number }): UnifiedLedgerEntry => ({
  account,
  amount: roundMoney(Math.max(0, amount)),
  businessDate,
  detail,
  direction,
  id: `ledger-${source}-${sourceId}-${direction}-${account}`,
  source,
  sourceId,
  storeId: normalizeStoreId(storeId),
  title,
});

const getProductUnitCost = (productsById: Map<string, Product>, productId: string, fallbackPrice: number) => {
  const product = productsById.get(productId);

  return Math.max(0, product?.cost ?? fallbackPrice * 0.7);
};

export const buildUnifiedAccountingLedger = ({
  cashClosures = [],
  expenses = [],
  generatedAt = new Date().toISOString(),
  orders = [],
  products = [],
  purchases = [],
  stockMovements = [],
}: {
  cashClosures?: CashClosure[];
  expenses?: OperatingExpense[];
  generatedAt?: string;
  orders?: AdminOrder[];
  products?: Product[];
  purchases?: PurchaseEntry[];
  stockMovements?: StockMovement[];
}): UnifiedAccountingLedgerReport => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const entries: UnifiedLedgerEntry[] = [];

  orders
    .filter((order) => order.status !== 'cancelled')
    .forEach((order) => {
      const businessDate = getBusinessDate(order.createdAt);
      const storeId = normalizeStoreId(order.storeId);
      const saleAmount = Math.max(0, order.total);
      const paymentAccount = getOrderPaymentAccount(order);

      entries.push(
        createEntry({
          account: paymentAccount,
          amount: saleAmount,
          businessDate,
          detail: `${order.customerName} · ${order.paymentMethod} · ${order.paymentStatus}`,
          direction: 'debit',
          source: 'order',
          sourceId: order.id,
          storeId,
          title: `Venta ${order.id}`,
        }),
        createEntry({
          account: 'sales_revenue',
          amount: saleAmount,
          businessDate,
          detail: `${order.items.length} producto(s) vendidos.`,
          direction: 'credit',
          source: 'order',
          sourceId: order.id,
          storeId,
          title: `Ingreso ${order.id}`,
        }),
      );

      if (order.paymentStatus === 'refunded') {
        entries.push(
          createEntry({
            account: 'refunds',
            amount: saleAmount,
            businessDate,
            detail: `${order.customerName} · reembolso registrado.`,
            direction: 'debit',
            source: 'refund',
            sourceId: order.id,
            storeId,
            title: `Reembolso ${order.id}`,
          }),
          createEntry({
            account: paymentAccount === 'accounts_receivable' ? 'digital_wallet' : paymentAccount,
            amount: saleAmount,
            businessDate,
            detail: `Salida por reembolso ${order.paymentMethod}.`,
            direction: 'credit',
            source: 'refund',
            sourceId: order.id,
            storeId,
            title: `Salida reembolso ${order.id}`,
          }),
        );
      }
    });

  purchases.forEach((purchase) => {
    const purchaseTotal = Math.max(0, purchase.quantity * purchase.unitCost);
    const paidAmount = Math.min(purchaseTotal, Math.max(0, purchase.paidAmount ?? (purchase.status === 'received' ? purchaseTotal : 0)));
    const payableAmount = Math.max(0, purchaseTotal - paidAmount);
    const businessDate = getBusinessDate(purchase.receivedAt ?? purchase.createdAt);
    const storeId = normalizeStoreId(purchase.storeId);

    entries.push(createEntry({
      account: 'inventory',
      amount: purchaseTotal,
      businessDate,
      detail: `${purchase.quantity} x ${purchase.productName} de ${purchase.supplierName}.`,
      direction: 'debit',
      source: 'purchase',
      sourceId: purchase.id,
      storeId,
      title: `Compra ${purchase.productName}`,
    }));

    if (paidAmount > 0) {
      entries.push(createEntry({
        account: 'cash',
        amount: paidAmount,
        businessDate,
        detail: `Pago a ${purchase.supplierName}.`,
        direction: 'credit',
        source: 'purchase',
        sourceId: purchase.id,
        storeId,
        title: `Pago compra ${purchase.productName}`,
      }));
    }

    if (payableAmount > 0 || paidAmount === 0) {
      entries.push(createEntry({
        account: 'accounts_payable',
        amount: payableAmount || purchaseTotal,
        businessDate,
        detail: `Pendiente con ${purchase.supplierName}.`,
        direction: 'credit',
        source: 'purchase',
        sourceId: purchase.id,
        storeId,
        title: `Por pagar ${purchase.productName}`,
      }));
    }
  });

  expenses.forEach((expense) => {
    const storeId = normalizeStoreId(expense.storeId);

    entries.push(
      createEntry({
        account: 'expenses',
        amount: expense.amount,
        businessDate: expense.businessDate,
        detail: `${expense.category}${expense.note ? ` · ${expense.note}` : ''}`,
        direction: 'debit',
        source: 'expense',
        sourceId: expense.id,
        storeId,
        title: `Gasto ${expense.category}`,
      }),
      createEntry({
        account: expense.paymentMethod === 'Efectivo' ? 'cash' : 'digital_wallet',
        amount: expense.amount,
        businessDate: expense.businessDate,
        detail: `Pagado por ${expense.paidBy ?? 'caja'} con ${expense.paymentMethod}.`,
        direction: 'credit',
        source: 'expense',
        sourceId: expense.id,
        storeId,
        title: `Salida gasto ${expense.category}`,
      }),
    );
  });

  cashClosures
    .filter((closure) => Math.abs(closure.difference) >= 0.01)
    .forEach((closure) => {
      const amount = Math.abs(closure.difference);
      const businessDate = closure.businessDate;
      const storeId = normalizeStoreId(closure.storeId);
      const detail = closure.differenceReason ?? closure.notes;

      entries.push(
        createEntry({
          account: 'cash_difference',
          amount,
          businessDate,
          detail,
          direction: closure.difference < 0 ? 'debit' : 'credit',
          source: 'cash_closure',
          sourceId: closure.id,
          storeId,
          title: `Diferencia caja ${closure.businessDate}`,
        }),
        createEntry({
          account: 'cash',
          amount,
          businessDate,
          detail: `Contrapartida de diferencia ${closure.businessDate}.`,
          direction: closure.difference < 0 ? 'credit' : 'debit',
          source: 'cash_closure',
          sourceId: closure.id,
          storeId,
          title: `Caja diferencia ${closure.businessDate}`,
        }),
      );
    });

  stockMovements
    .filter((movement) => movement.type === 'adjustment' && movement.quantity < 0)
    .filter((movement) => /merma|venc|perdida|loss|waste/i.test(movement.reason))
    .forEach((movement) => {
      const unitCost = getProductUnitCost(productsById, movement.productId, 0);
      const amount = Math.abs(movement.quantity) * unitCost;

      entries.push(
        createEntry({
          account: 'shrinkage',
          amount,
          businessDate: getBusinessDate(movement.createdAt),
          detail: movement.reason,
          direction: 'debit',
          source: 'stock_movement',
          sourceId: movement.id,
          storeId: normalizeStoreId(movement.storeId),
          title: `Merma ${movement.productName}`,
        }),
        createEntry({
          account: 'inventory',
          amount,
          businessDate: getBusinessDate(movement.createdAt),
          detail: `Salida de inventario por ${movement.reason}.`,
          direction: 'credit',
          source: 'stock_movement',
          sourceId: movement.id,
          storeId: normalizeStoreId(movement.storeId),
          title: `Inventario ${movement.productName}`,
        }),
      );
    });

  const sortedEntries = entries
    .filter((entry) => entry.amount > 0)
    .sort((first, second) => first.businessDate.localeCompare(second.businessDate) || first.id.localeCompare(second.id));
  const totalsByAccount = Array.from(
    sortedEntries.reduce<Map<UnifiedLedgerAccount, { credit: number; debit: number }>>((totals, entry) => {
      const current = totals.get(entry.account) ?? { credit: 0, debit: 0 };
      current[entry.direction] += entry.amount;
      totals.set(entry.account, current);
      return totals;
    }, new Map()),
  )
    .map(([account, totals]) => ({
      account,
      credit: roundMoney(totals.credit),
      debit: roundMoney(totals.debit),
      net: roundMoney(totals.debit - totals.credit),
    }))
    .sort((first, second) => first.account.localeCompare(second.account));
  const debitTotal = roundMoney(sortedEntries.filter((entry) => entry.direction === 'debit').reduce((total, entry) => total + entry.amount, 0));
  const creditTotal = roundMoney(sortedEntries.filter((entry) => entry.direction === 'credit').reduce((total, entry) => total + entry.amount, 0));

  return {
    entries: sortedEntries,
    generatedAt,
    summary: {
      creditTotal,
      debitTotal,
      expenseTotal: roundMoney(sortedEntries.filter((entry) => entry.account === 'expenses').reduce((total, entry) => total + entry.amount, 0)),
      refundTotal: roundMoney(sortedEntries.filter((entry) => entry.account === 'refunds').reduce((total, entry) => total + entry.amount, 0)),
      saleTotal: roundMoney(sortedEntries.filter((entry) => entry.account === 'sales_revenue').reduce((total, entry) => total + entry.amount, 0)),
      shrinkageTotal: roundMoney(sortedEntries.filter((entry) => entry.account === 'shrinkage').reduce((total, entry) => total + entry.amount, 0)),
      totalEntries: sortedEntries.length,
      unbalancedAmount: roundMoney(debitTotal - creditTotal),
    },
    totalsByAccount,
  };
};
