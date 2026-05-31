import {
  normalizeOperatingExpense,
  sortOperatingExpenses,
  type OperatingExpense,
} from '../utils/accounting';
import { normalizeStoreId } from '../utils/multiStore';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';

const OPERATING_EXPENSES_STORAGE_KEY = '@appmayda/operating-expenses';

export type { AccountingMonthlyReport, OperatingExpense, OperatingExpenseCategory, OperatingExpenseDraft } from '../utils/accounting';
export {
  buildAccountingMonthlyReport,
  createOperatingExpense,
  emptyOperatingExpenseDraft,
  filterOperatingExpensesByBusinessDate,
  filterOperatingExpensesByMonth,
  operatingExpenseCategories,
  operatingExpenseCategoryLabels,
  sumOperatingExpenses,
  summarizeExpensesByCategory,
  summarizeExpensesByPaymentMethod,
} from '../utils/accounting';

const toSupabaseExpense = (expense: OperatingExpense) => ({
  amount: expense.amount,
  business_date: expense.businessDate,
  category: expense.category,
  client_action_id: expense.clientActionId,
  created_at: expense.createdAt,
  id: expense.id,
  note: expense.note ?? null,
  paid_by: expense.paidBy ?? null,
  payment_method: expense.paymentMethod,
  store_id: normalizeStoreId(expense.storeId),
});

const fromSupabaseExpense = (row: Record<string, unknown>): OperatingExpense =>
  normalizeOperatingExpense({
    amount: Number(row.amount ?? 0),
    businessDate: String(row.business_date ?? ''),
    category: String(row.category ?? 'otros') as OperatingExpense['category'],
    clientActionId: String(row.client_action_id ?? ''),
    createdAt: String(row.created_at ?? ''),
    id: String(row.id ?? ''),
    note: typeof row.note === 'string' ? row.note : undefined,
    paidBy: typeof row.paid_by === 'string' ? row.paid_by : undefined,
    paymentMethod: String(row.payment_method ?? 'Efectivo') as OperatingExpense['paymentMethod'],
    storeId: typeof row.store_id === 'string' ? row.store_id : undefined,
  });

export const loadOperatingExpenses = async () => {
  const localExpenses = sortOperatingExpenses(await readJsonStorage<OperatingExpense[]>(OPERATING_EXPENSES_STORAGE_KEY, []));

  if (!isSupabaseConfigured()) {
    return localExpenses;
  }

  try {
    const rows = await supabaseFetch<Record<string, unknown>[]>(
      'operating_expenses?select=*&order=created_at.desc&limit=240',
    );
    const merged = sortOperatingExpenses([
      ...rows.map(fromSupabaseExpense),
      ...localExpenses,
    ]).filter((expense, index, allExpenses) => allExpenses.findIndex((item) => item.id === expense.id) === index);

    await writeJsonStorage(OPERATING_EXPENSES_STORAGE_KEY, merged).catch(() => undefined);
    return merged;
  } catch {
    return localExpenses;
  }
};

export const saveOperatingExpenses = async (expenses: OperatingExpense[]) => {
  const nextExpenses = sortOperatingExpenses(expenses).slice(0, 240);

  await writeJsonStorage(OPERATING_EXPENSES_STORAGE_KEY, nextExpenses);
  return nextExpenses;
};

export const saveOperatingExpense = async (expense: OperatingExpense) => {
  const normalizedExpense = normalizeOperatingExpense(expense);
  const currentExpenses = await loadOperatingExpenses();
  const nextExpenses = await saveOperatingExpenses([
    normalizedExpense,
    ...currentExpenses.filter((currentExpense) => currentExpense.id !== normalizedExpense.id),
  ]);

  if (isSupabaseConfigured()) {
    await supabaseFetch('operating_expenses?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: toSupabaseExpense(normalizedExpense),
    }).catch(() => undefined);
  }

  return nextExpenses;
};
