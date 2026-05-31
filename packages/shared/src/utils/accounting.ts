import type { PaymentMethod, Product } from '../types/shop';
import type { AdminListOrder } from './adminPerformance';
import { createClientActionId } from './adminRpcSync';
import { createBusinessDateKey } from './cashClose';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';
import type { PurchaseEntry } from './purchasePlanning';

export type OperatingExpenseCategory = 'bolsas' | 'movilidad' | 'otros' | 'servicios' | 'sueldos';

export type OperatingExpense = {
  amount: number;
  businessDate: string;
  category: OperatingExpenseCategory;
  clientActionId: string;
  createdAt: string;
  id: string;
  note?: string;
  paidBy?: string;
  paymentMethod: PaymentMethod;
  storeId?: string;
};

export type OperatingExpenseDraft = {
  amount: string;
  category: OperatingExpenseCategory;
  note: string;
  paymentMethod: PaymentMethod;
};

export type ExpenseSummaryLine<Key extends string> = {
  key: Key;
  label: string;
  total: number;
};

export type AccountingMonthlyReport = {
  cashFlowAfterPurchases: number;
  expenseByCategory: Array<ExpenseSummaryLine<OperatingExpenseCategory>>;
  expenseByPaymentMethod: Array<ExpenseSummaryLine<PaymentMethod>>;
  grossProfit: number;
  merchandiseCost: number;
  monthKey: string;
  netProfit: number;
  operatingExpenses: number;
  orderCount: number;
  paidPurchases: number;
  purchaseCount: number;
  sales: number;
};

export const operatingExpenseCategoryLabels: Record<OperatingExpenseCategory, string> = {
  bolsas: 'Bolsas',
  movilidad: 'Movilidad',
  otros: 'Otros',
  servicios: 'Servicios',
  sueldos: 'Sueldos',
};

export const operatingExpenseCategories = Object.keys(
  operatingExpenseCategoryLabels,
) as OperatingExpenseCategory[];

export const emptyOperatingExpenseDraft: OperatingExpenseDraft = {
  amount: '',
  category: 'movilidad',
  note: '',
  paymentMethod: 'Efectivo',
};

const paymentMethods: PaymentMethod[] = ['Efectivo', 'Yape', 'Plin'];

const parseDate = (value: string) => {
  const timestamp = Date.parse(value);

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const getMonthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

const isInMonth = (value: string | undefined, monthKey: string) => {
  const timestamp = parseDate(value ?? '');

  if (timestamp <= 0) {
    return false;
  }

  const date = new Date(timestamp);

  return getMonthKey(date) === monthKey;
};

export const normalizeOperatingExpenseAmount = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.round(value * 100) / 100) : 0;

export const normalizeOperatingExpense = (expense: OperatingExpense): OperatingExpense => {
  const createdAt = expense.createdAt || new Date().toISOString();
  const businessDate = expense.businessDate || createBusinessDateKey(new Date(createdAt));
  const category = operatingExpenseCategories.includes(expense.category) ? expense.category : 'otros';

  return {
    ...expense,
    amount: normalizeOperatingExpenseAmount(expense.amount),
    businessDate,
    category,
    clientActionId: expense.clientActionId || createClientActionId('admin_operating_expense', expense.id),
    createdAt,
    note: expense.note?.trim() || undefined,
    paidBy: expense.paidBy?.trim() || undefined,
    paymentMethod: paymentMethods.includes(expense.paymentMethod) ? expense.paymentMethod : 'Efectivo',
    storeId: normalizeStoreId(expense.storeId),
  };
};

export const createOperatingExpense = ({
  amount,
  businessDate,
  category,
  createdAt = new Date().toISOString(),
  note,
  paidBy,
  paymentMethod,
  storeId = DEFAULT_STORE_ID,
}: {
  amount: number;
  businessDate?: string;
  category: OperatingExpenseCategory;
  createdAt?: string;
  note?: string;
  paidBy?: string;
  paymentMethod: PaymentMethod;
  storeId?: string;
}): OperatingExpense => {
  const safeBusinessDate = businessDate || createBusinessDateKey(new Date(createdAt));
  const normalizedStoreId = normalizeStoreId(storeId);
  const id = `expense-${normalizedStoreId}-${safeBusinessDate}-${Date.parse(createdAt) || Date.now()}`;

  return normalizeOperatingExpense({
    amount,
    businessDate: safeBusinessDate,
    category,
    clientActionId: createClientActionId('admin_operating_expense', id),
    createdAt,
    id,
    note,
    paidBy,
    paymentMethod,
    storeId: normalizedStoreId,
  });
};

export const sortOperatingExpenses = (expenses: OperatingExpense[]) =>
  [...expenses].map(normalizeOperatingExpense).sort((first, second) => parseDate(second.createdAt) - parseDate(first.createdAt));

export const filterOperatingExpensesByBusinessDate = (
  expenses: OperatingExpense[],
  businessDate = createBusinessDateKey(),
) => sortOperatingExpenses(expenses).filter((expense) => expense.businessDate === businessDate);

export const filterOperatingExpensesByMonth = (expenses: OperatingExpense[], monthKey: string) =>
  sortOperatingExpenses(expenses).filter((expense) => isInMonth(expense.createdAt, monthKey) || expense.businessDate.startsWith(monthKey));

export const sumOperatingExpenses = (expenses: Pick<OperatingExpense, 'amount'>[]) =>
  expenses.reduce((total, expense) => total + normalizeOperatingExpenseAmount(expense.amount), 0);

export const summarizeExpensesByCategory = (expenses: OperatingExpense[]): Array<ExpenseSummaryLine<OperatingExpenseCategory>> =>
  operatingExpenseCategories.map((category) => ({
    key: category,
    label: operatingExpenseCategoryLabels[category],
    total: sumOperatingExpenses(expenses.filter((expense) => expense.category === category)),
  }));

export const summarizeExpensesByPaymentMethod = (expenses: OperatingExpense[]): Array<ExpenseSummaryLine<PaymentMethod>> =>
  paymentMethods.map((method) => ({
    key: method,
    label: method,
    total: sumOperatingExpenses(expenses.filter((expense) => expense.paymentMethod === method)),
  }));

const calculateOrderMerchandiseCost = (
  order: AdminListOrder,
  productById: Map<string, Product>,
  fallbackMargin: number,
) => {
  const safeFallbackMargin = Math.min(Math.max(fallbackMargin, 0), 1);

  return order.items.reduce((total, item) => {
    const product = productById.get(item.productId);
    const quantity = Math.max(0, item.quantity);
    const unitCost =
      product?.cost !== undefined && Number.isFinite(product.cost) && product.cost >= 0
        ? product.cost
        : Math.max(0, item.price) * (1 - safeFallbackMargin);

    return total + unitCost * quantity;
  }, 0);
};

export const buildAccountingMonthlyReport = <Order extends AdminListOrder>({
  expenses,
  fallbackMargin = 0.3,
  monthDate = new Date(),
  orders,
  products,
  purchases,
}: {
  expenses: OperatingExpense[];
  fallbackMargin?: number;
  monthDate?: Date;
  orders: Order[];
  products: Product[];
  purchases: PurchaseEntry[];
}): AccountingMonthlyReport => {
  const monthKey = getMonthKey(monthDate);
  const productById = new Map(products.map((product) => [product.id, product]));
  const billableOrders = orders.filter((order) => order.status !== 'cancelled' && isInMonth(order.createdAt, monthKey));
  const monthExpenses = filterOperatingExpensesByMonth(expenses, monthKey);
  const receivedPurchases = purchases.filter((purchase) => {
    const purchaseDate = purchase.receivedAt ?? purchase.createdAt;

    return purchase.status === 'received' && isInMonth(purchaseDate, monthKey);
  });
  const sales = billableOrders.reduce((total, order) => total + Math.max(0, order.total), 0);
  const merchandiseCost = billableOrders.reduce(
    (total, order) => total + calculateOrderMerchandiseCost(order, productById, fallbackMargin),
    0,
  );
  const operatingExpenses = sumOperatingExpenses(monthExpenses);
  const paidPurchases = receivedPurchases.reduce(
    (total, purchase) => total + normalizeOperatingExpenseAmount(purchase.unitCost * purchase.quantity),
    0,
  );
  const grossProfit = sales - merchandiseCost;
  const netProfit = grossProfit - operatingExpenses;

  return {
    cashFlowAfterPurchases: sales - paidPurchases - operatingExpenses,
    expenseByCategory: summarizeExpensesByCategory(monthExpenses),
    expenseByPaymentMethod: summarizeExpensesByPaymentMethod(monthExpenses),
    grossProfit,
    merchandiseCost,
    monthKey,
    netProfit,
    operatingExpenses,
    orderCount: billableOrders.length,
    paidPurchases,
    purchaseCount: receivedPurchases.length,
    sales,
  };
};
