import { useMemo } from 'react';

import {
  buildAccountingMonthlyReport,
  buildAdvancedFinancialReconciliationReport,
  buildPaymentReconciliationReport,
  buildUnifiedAccountingLedger,
  reconcileDigitalPaymentLedger,
  type AdminOrder,
  type AdminOrderPaymentHistoryEvent,
  type AdvancedFinancialReconciliationReport,
  type CashClosure,
  type DigitalPaymentLedgerReport,
  type OperatingExpense,
  type PaymentReconciliationReport,
  type Product,
  type PurchaseEntry,
  type StockMovement,
  type UnifiedAccountingLedgerReport,
} from '@appmayda/shared/admin';

type UseAdminFinanceDomainParams = {
  cashClosures: CashClosure[];
  fallbackMargin: number;
  now: Date;
  operatingExpenses: OperatingExpense[];
  orderPaymentHistory: AdminOrderPaymentHistoryEvent[];
  orders: AdminOrder[];
  products: Product[];
  purchases: PurchaseEntry[];
  stockMovements: StockMovement[];
};

export function useAdminFinanceDomain({
  cashClosures,
  fallbackMargin,
  now,
  operatingExpenses,
  orderPaymentHistory,
  orders,
  products,
  purchases,
  stockMovements,
}: UseAdminFinanceDomainParams) {
  const accountingMonthlyReport = useMemo(
    () =>
      buildAccountingMonthlyReport({
        expenses: operatingExpenses,
        fallbackMargin,
        monthDate: now,
        orders,
        products,
        purchases,
      }),
    [fallbackMargin, now, operatingExpenses, orders, products, purchases],
  );
  const paymentReconciliationReport = useMemo<PaymentReconciliationReport>(
    () => buildPaymentReconciliationReport(orders, { now }),
    [orders, now],
  );
  const digitalPaymentLedgerReport = useMemo<DigitalPaymentLedgerReport>(
    () => reconcileDigitalPaymentLedger(orders, { history: orderPaymentHistory }),
    [orderPaymentHistory, orders],
  );
  const advancedFinancialReconciliationReport = useMemo<AdvancedFinancialReconciliationReport>(
    () =>
      buildAdvancedFinancialReconciliationReport({
        cashClosures,
        expenses: operatingExpenses,
        generatedAt: now.toISOString(),
        orders,
        paymentHistory: orderPaymentHistory,
        purchases,
      }),
    [cashClosures, now, operatingExpenses, orderPaymentHistory, orders, purchases],
  );
  const unifiedAccountingLedgerReport = useMemo<UnifiedAccountingLedgerReport>(
    () =>
      buildUnifiedAccountingLedger({
        cashClosures,
        expenses: operatingExpenses,
        generatedAt: now.toISOString(),
        orders,
        products,
        purchases,
        stockMovements,
      }),
    [cashClosures, now, operatingExpenses, orders, products, purchases, stockMovements],
  );

  return {
    accountingMonthlyReport,
    advancedFinancialReconciliationReport,
    digitalPaymentLedgerReport,
    paymentReconciliationReport,
    unifiedAccountingLedgerReport,
  };
}
