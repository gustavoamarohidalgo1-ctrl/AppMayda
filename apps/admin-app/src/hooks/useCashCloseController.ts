import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert } from 'react-native';

import type { AuditEntityType, AuditEvent } from '@appmayda/shared/admin';
import {
  closeCashShift,
  createBusinessDateKey,
  createOperatingExpense,
  createCashClosure,
  createCashShift,
  createCashClosureSnapshot,
  emptyOperatingExpenseDraft,
  filterOperatingExpensesByBusinessDate,
  getOpenCashShift,
  isCashDifferenceReasonRequired,
  loadCashShifts,
  operatingExpenseCategoryLabels,
  saveCashShifts,
  saveCashClosure,
  saveOperatingExpense,
  type CashClosure,
  type CashShift,
  type OperatingExpense,
  type OperatingExpenseDraft,
} from '@appmayda/shared/admin';
import type { AdminOrder, AdminSession } from '@appmayda/shared/admin';
import type { PaymentMethod } from '@appmayda/shared/admin';
import { formatCurrency } from '@appmayda/shared/admin';

type AuditRecorder = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

export type CashCloseStats = {
  byPayment: Array<{ method: PaymentMethod; total: number }>;
  cancelledCount: number;
  paidTotal: number;
  pendingCashCount: number;
  pendingCashTotal: number;
  expenseTotal: number;
  netExpectedTotal: number;
  totalOrders: number;
  totalSales: number;
};

type UseCashCloseControllerParams = {
  adminSession: AdminSession | null;
  canManageCash: boolean;
  cashClosures: CashClosure[];
  onRecordAudit: AuditRecorder;
  operatingExpenses: OperatingExpense[];
  orders: AdminOrder[];
  paymentMethods: PaymentMethod[];
  setCashClosures: Dispatch<SetStateAction<CashClosure[]>>;
  setOperatingExpenses: Dispatch<SetStateAction<OperatingExpense[]>>;
  storeId: string;
};

const createEmptyCashCountDraft = (paymentMethods: PaymentMethod[]) =>
  paymentMethods.reduce<Record<PaymentMethod, string>>(
    (draft, method) => ({
      ...draft,
      [method]: '',
    }),
    {} as Record<PaymentMethod, string>,
  );

const parseMoneyInput = (value: string) => {
  const normalizedValue = value.replace(',', '.').trim();
  const parsedValue = Number(normalizedValue);

  return Number.isFinite(parsedValue) ? Math.max(0, parsedValue) : 0;
};

const formatMoneyInput = (value: number) => value.toFixed(2);

export function useCashCloseController({
  adminSession,
  canManageCash,
  cashClosures,
  onRecordAudit,
  operatingExpenses,
  orders,
  paymentMethods,
  setCashClosures,
  setOperatingExpenses,
  storeId,
}: UseCashCloseControllerParams) {
  const [cashCountDraft, setCashCountDraft] = useState<Record<PaymentMethod, string>>(
    () => createEmptyCashCountDraft(paymentMethods),
  );
  const [cashCloseNote, setCashCloseNote] = useState('');
  const [cashDifferenceReason, setCashDifferenceReason] = useState('');
  const [cashShiftOpeningNote, setCashShiftOpeningNote] = useState('');
  const [expenseDraft, setExpenseDraft] = useState<OperatingExpenseDraft>(emptyOperatingExpenseDraft);
  const [cashShifts, setCashShifts] = useState<CashShift[]>([]);
  const [isClosingCash, setIsClosingCash] = useState(false);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [isOpeningCashShift, setIsOpeningCashShift] = useState(false);
  const businessDate = createBusinessDateKey();
  const activeCashShift = useMemo(() => getOpenCashShift(cashShifts, businessDate, storeId), [businessDate, cashShifts, storeId]);
  const todayExpenses = useMemo(
    () => filterOperatingExpensesByBusinessDate(operatingExpenses, businessDate)
      .filter((expense) => expense.storeId === storeId),
    [businessDate, operatingExpenses, storeId],
  );

  useEffect(() => {
    loadCashShifts()
      .then(setCashShifts)
      .catch(() => undefined);
  }, []);

  const cashCloseStats = useMemo<CashCloseStats>(() => {
    const now = new Date();
    const todayKey = now.toDateString();
    const todayOrders = orders.filter((order) => new Date(order.createdAt).toDateString() === todayKey);
    const billableOrders = todayOrders.filter((order) => order.status !== 'cancelled');
    const cancelledOrders = todayOrders.filter((order) => order.status === 'cancelled');
    const pendingCash = billableOrders.filter(
      (order) => order.paymentMethod === 'Efectivo' && order.status !== 'delivered',
    );
    const paidOrders = billableOrders.filter(
      (order) => order.paymentMethod !== 'Efectivo' || order.status === 'delivered',
    );
    const byPayment = paymentMethods.map((method) => ({
      method,
      total: billableOrders
        .filter((order) => order.paymentMethod === method)
        .reduce((total, order) => total + order.total, 0),
    }));
    const expenseTotal = todayExpenses.reduce((total, expense) => total + expense.amount, 0);

    return {
      byPayment,
      cancelledCount: cancelledOrders.length,
      expenseTotal,
      netExpectedTotal: Math.max(0, byPayment.reduce((total, payment) => total + payment.total, 0) - expenseTotal),
      pendingCashCount: pendingCash.length,
      pendingCashTotal: pendingCash.reduce((total, order) => total + order.total, 0),
      paidTotal: paidOrders.reduce((total, order) => total + order.total, 0),
      totalOrders: todayOrders.length,
      totalSales: billableOrders.reduce((total, order) => total + order.total, 0),
    };
  }, [orders, paymentMethods, todayExpenses]);

  const cashExpectedByMethod = useMemo(
    () =>
      cashCloseStats.byPayment.reduce<Record<PaymentMethod, number>>(
        (summary, payment) => ({
          ...summary,
          [payment.method]: Math.max(
            0,
            payment.total - todayExpenses
              .filter((expense) => expense.paymentMethod === payment.method)
              .reduce((total, expense) => total + expense.amount, 0),
          ),
        }),
        paymentMethods.reduce<Record<PaymentMethod, number>>(
          (summary, method) => ({
            ...summary,
            [method]: 0,
          }),
          {} as Record<PaymentMethod, number>,
        ),
      ),
    [cashCloseStats.byPayment, paymentMethods, todayExpenses],
  );

  useEffect(() => {
    const draftIsEmpty = paymentMethods.every((method) => cashCountDraft[method]?.trim() === '');

    if (!draftIsEmpty) {
      return;
    }

    setCashCountDraft(
      paymentMethods.reduce<Record<PaymentMethod, string>>(
        (draft, method) => ({
          ...draft,
          [method]: formatMoneyInput(cashExpectedByMethod[method] ?? 0),
        }),
        {} as Record<PaymentMethod, string>,
      ),
    );
  }, [cashCountDraft, cashExpectedByMethod, paymentMethods]);

  const cashClosurePreview = useMemo(
    () =>
      createCashClosure({
        closedBy: adminSession?.email,
        differenceReason: cashDifferenceReason,
        notes: cashCloseNote,
        openedAt: activeCashShift?.openedAt,
        openedBy: activeCashShift?.openedBy,
        openingNote: activeCashShift?.openingNote,
        payments: paymentMethods.map((method) => ({
          countedTotal: parseMoneyInput(cashCountDraft[method] ?? ''),
          expectedTotal: cashExpectedByMethod[method] ?? 0,
          method,
        })),
        shiftId: activeCashShift?.id,
        expenses: todayExpenses,
        snapshot: createCashClosureSnapshot(orders, new Date().toISOString(), todayExpenses, storeId),
        storeId,
      }),
    [activeCashShift, adminSession?.email, cashCloseNote, cashCountDraft, cashDifferenceReason, cashExpectedByMethod, orders, paymentMethods, storeId, todayExpenses],
  );

  const updateExpenseDraft = <Field extends keyof OperatingExpenseDraft>(
    field: Field,
    value: OperatingExpenseDraft[Field],
  ) => {
    setExpenseDraft((current) => ({ ...current, [field]: value }));
  };

  const saveExpenseDraft = async () => {
    if (!canManageCash) {
      Alert.alert('Accion no permitida', 'Tu rol no puede registrar gastos ni modificar caja.');
      return;
    }

    if (isSavingExpense) {
      return;
    }

    const amount = parseMoneyInput(expenseDraft.amount);

    if (amount <= 0) {
      Alert.alert('Gasto incompleto', 'Ingresa un monto mayor a cero.');
      return;
    }

    setIsSavingExpense(true);

    try {
      const expense = createOperatingExpense({
        amount,
        category: expenseDraft.category,
        note: expenseDraft.note,
        paidBy: adminSession?.email,
        paymentMethod: expenseDraft.paymentMethod,
        storeId,
      });
      const nextExpenses = await saveOperatingExpense(expense);

      setOperatingExpenses(nextExpenses);
      setExpenseDraft(emptyOperatingExpenseDraft);
      await onRecordAudit(
        'operating_expense_created',
        'report',
        expense.id,
        `${operatingExpenseCategoryLabels[expense.category]} ${formatCurrency(expense.amount)}`,
        'normal',
        { storeId },
      );
    } catch (error) {
      Alert.alert('No se pudo guardar gasto', error instanceof Error ? error.message : 'Intenta nuevamente.');
    } finally {
      setIsSavingExpense(false);
    }
  };

  const openCashShift = async () => {
    if (!canManageCash) {
      Alert.alert('Accion no permitida', 'Tu rol no puede abrir turno de caja.');
      return;
    }

    if (isOpeningCashShift) {
      return;
    }

    if (activeCashShift) {
      Alert.alert('Turno ya abierto', `El turno ${activeCashShift.id} ya esta activo.`);
      return;
    }

    setIsOpeningCashShift(true);

    try {
      const shift = createCashShift({
        openedBy: adminSession?.email ?? 'admin local',
        openingNote: cashShiftOpeningNote,
        storeId,
      });
      const nextShifts = [shift, ...cashShifts].slice(0, 120);

      await saveCashShifts(nextShifts);
      setCashShifts(nextShifts);
      setCashShiftOpeningNote('');
      await onRecordAudit(
        'cash_shift_opened',
        'report',
        shift.id,
        `Turno abierto por ${shift.openedBy}`,
        'normal',
        { storeId },
      );
      Alert.alert('Turno abierto', `Turno ${shift.businessDate} iniciado.`);
    } catch (error) {
      Alert.alert('No se pudo abrir turno', error instanceof Error ? error.message : 'Intenta nuevamente.');
    } finally {
      setIsOpeningCashShift(false);
    }
  };

  const closeCashDay = async () => {
    if (!canManageCash) {
      Alert.alert('Accion no permitida', 'Tu rol no puede cerrar caja.');
      return;
    }

    if (isClosingCash) {
      return;
    }

    if (!activeCashShift) {
      Alert.alert('Abre un turno', 'Debes abrir turno antes de cerrar caja.');
      return;
    }

    if (isCashDifferenceReasonRequired(cashClosurePreview)) {
      Alert.alert('Motivo requerido', 'Ingresa el motivo de la diferencia antes de cerrar caja.');
      return;
    }

    setIsClosingCash(true);

    try {
      const closure = cashClosurePreview;
      const closedShift = closeCashShift({
        closedAt: closure.closedAt,
        closedBy: adminSession?.email ?? 'admin local',
        closure,
        shift: activeCashShift,
      });
      const nextShifts = [closedShift, ...cashShifts.filter((shift) => shift.id !== closedShift.id)].slice(0, 120);

      await saveCashClosure(closure);
      await saveCashShifts(nextShifts);
      setCashClosures((current) => [closure, ...current.filter((item) => item.id !== closure.id)].slice(0, 90));
      setCashShifts(nextShifts);
      setCashCloseNote('');
      setCashDifferenceReason('');
      await onRecordAudit(
        'cash_day_closed',
        'report',
        closure.businessDate,
        `Esperado ${formatCurrency(closure.expectedTotal)} - diferencia ${formatCurrency(closure.difference)}`,
        closure.difference !== 0 ? 'high' : 'normal',
        {
          closed_by: closure.closedBy ?? null,
          difference_reason: closure.differenceReason ?? null,
          expense_total: closure.expenseTotal ?? 0,
          opened_by: closure.openedBy ?? null,
          shift_id: closure.shiftId ?? null,
          storeId,
        },
      );
      Alert.alert('Caja cerrada', `Cierre ${closure.businessDate} guardado con diferencia ${formatCurrency(closure.difference)}.`);
    } catch (error) {
      Alert.alert('No se pudo cerrar caja', error instanceof Error ? error.message : 'Intenta nuevamente.');
    } finally {
      setIsClosingCash(false);
    }
  };

  return {
    activeCashShift,
    cashCloseNote,
    cashCloseStats,
    cashClosurePreview,
    cashClosures,
    cashCountDraft,
    cashDifferenceReason,
    cashShiftOpeningNote,
    cashShifts,
    closeCashDay,
    expenseDraft,
    isClosingCash,
    isOpeningCashShift,
    isSavingExpense,
    openCashShift,
    saveExpenseDraft,
    setCashCloseNote,
    setCashCountDraft,
    setCashDifferenceReason,
    setCashShiftOpeningNote,
    todayExpenses,
    updateExpenseDraft,
  };
}
