import type { CashClosure } from '../services/cashCloseService';
import type { PromotionSettings } from '../services/promotionService';
import type { Product } from '../types/shop';
import type { OperatingExpense } from './accounting';
import type { DemandForecastReport } from './demandForecast';
import type { OwnerReplenishmentReport } from './ownerReplenishmentRules';
import type { ReturnsRefundsReport } from './returnsRefunds';
import type { SupplierPayableReport } from './supplierAccountsPayable';

export type ProjectedCashFlowRisk = 'green' | 'red' | 'yellow';

export type ProjectedCashFlowLine = {
  campaignLiftAmount: number;
  dateKey: string;
  expectedSales: number;
  netCashChange: number;
  ownerPurchaseAmount: number;
  projectedExpenses: number;
  refundExposure: number;
  runningCash: number;
  safetyGap: number;
  supplierPayablesDue: number;
  risk: ProjectedCashFlowRisk;
};

export type ProjectedCashFlowReport = {
  generatedAt: string;
  lines: ProjectedCashFlowLine[];
  summary: {
    canBuyToday: boolean;
    committedCashAmount: number;
    endingCash: number;
    forecastDays: number;
    minimumCash: number;
    recommendedAction: string;
    safetyCashBuffer: number;
    totalCampaignLiftAmount: number;
    totalExpectedSales: number;
    totalOwnerPurchaseAmount: number;
    totalProjectedExpenses: number;
    totalRefundExposure: number;
    totalSupplierPayablesDue: number;
  };
};

const DAY_MS = 24 * 60 * 60 * 1000;

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getInitialCash = (cashClosurePreview: CashClosure) => {
  const countedTotal = Math.max(0, cashClosurePreview.countedTotal);

  if (countedTotal > 0) {
    return countedTotal;
  }

  return Math.max(0, cashClosurePreview.expectedTotal - (cashClosurePreview.expenseTotal ?? 0));
};

const isScheduleActiveOnDate = (schedule: PromotionSettings['offerSchedule'] | undefined, dateKey: string) => {
  if (!schedule?.active) {
    return false;
  }

  if (schedule.startDate && dateKey < schedule.startDate) {
    return false;
  }

  if (schedule.endDate && dateKey > schedule.endDate) {
    return false;
  }

  return true;
};

const getExpectedSalesByDate = (forecast: DemandForecastReport, products: Product[]) => {
  const productPriceById = new Map(products.map((product) => [product.id, product.price]));

  return forecast.lines.reduce<Map<string, number>>((totals, line) => {
    const price = productPriceById.get(line.productId) ?? 0;
    totals.set(line.dateKey, (totals.get(line.dateKey) ?? 0) + line.expectedDemand * price);
    return totals;
  }, new Map<string, number>());
};

const getPayablesByDate = (supplierPayableReport: SupplierPayableReport, now: Date, dateKeys: string[]) => {
  const dateKeySet = new Set(dateKeys);
  const firstDateKey = dateKeys[0] ?? toDateKey(now);

  return supplierPayableReport.invoices
    .filter((invoice) => invoice.remainingAmount > 0)
    .reduce<Map<string, number>>((totals, invoice) => {
      const dueTime = parseTime(invoice.cashFlowDate ?? invoice.expectedAt);
      const dueDateKey = dueTime > 0 ? toDateKey(new Date(dueTime)) : firstDateKey;
      const bucket = dateKeySet.has(dueDateKey) && dueDateKey >= firstDateKey ? dueDateKey : firstDateKey;

      totals.set(bucket, (totals.get(bucket) ?? 0) + invoice.remainingAmount);
      return totals;
    }, new Map<string, number>());
};

const getExpenseAverage = (expenses: OperatingExpense[], now: Date) => {
  const cutoff = now.getTime() - 30 * DAY_MS;
  const recentExpenses = expenses.filter((expense) => {
    const timestamp = parseTime(expense.createdAt);

    return timestamp > 0 && timestamp >= cutoff;
  });

  return recentExpenses.reduce((total, expense) => total + expense.amount, 0) / 30;
};

const getExpensesByDate = (expenses: OperatingExpense[]) =>
  expenses.reduce<Map<string, number>>((totals, expense) => {
    totals.set(expense.businessDate, (totals.get(expense.businessDate) ?? 0) + expense.amount);
    return totals;
  }, new Map<string, number>());

const getRefundExposure = (returnsRefundsReport: ReturnsRefundsReport) =>
  returnsRefundsReport.lines
    .filter((line) => line.status === 'open' || line.status === 'in_review' || line.approvalRequired)
    .reduce((total, line) => total + Math.max(0, line.refundAmount), 0);

const getCampaignLift = ({
  date,
  dateKey,
  expectedSales,
  promotions,
}: {
  date: Date;
  dateKey: string;
  expectedSales: number;
  promotions?: PromotionSettings | null;
}) => {
  if (!promotions) {
    return 0;
  }

  const scheduleLift = isScheduleActiveOnDate(promotions.offerSchedule, dateKey) ? 0.08 : 0;
  const weeklyLift = promotions.weeklyCampaigns.some((campaign) => campaign.active && campaign.dayOfWeek === date.getDay()) ? 0.05 : 0;
  const couponLift = promotions.coupon.active ? 0.03 : 0;

  return expectedSales * Math.min(0.16, scheduleLift + weeklyLift + couponLift);
};

const getRisk = (runningCash: number, safetyCashBuffer: number): ProjectedCashFlowRisk => {
  if (runningCash < 0) {
    return 'red';
  }

  if (runningCash < safetyCashBuffer) {
    return 'yellow';
  }

  return 'green';
};

const getRecommendedAction = ({
  canBuyToday,
  minimumCash,
  safetyCashBuffer,
}: {
  canBuyToday: boolean;
  minimumCash: number;
  safetyCashBuffer: number;
}) => {
  if (!canBuyToday) {
    return 'No comprar hoy: bajar cantidad, aplazar pagos o asegurar ventas cobradas antes de comprometer caja.';
  }

  if (minimumCash < safetyCashBuffer) {
    return 'Comprar solo lo critico y mantener vigilancia diaria de caja.';
  }

  return 'Compra sugerida viable sin romper el colchon de caja semanal.';
};

export const buildProjectedCashFlowReport = ({
  cashClosurePreview,
  demandForecastReport,
  expenses = [],
  forecastDays = 7,
  now = new Date(),
  ownerReplenishmentReport,
  products,
  promotions,
  returnsRefundsReport,
  safetyCashBuffer = 250,
  supplierPayableReport,
}: {
  cashClosurePreview: CashClosure;
  demandForecastReport: DemandForecastReport;
  expenses?: OperatingExpense[];
  forecastDays?: number;
  now?: Date;
  ownerReplenishmentReport: OwnerReplenishmentReport;
  products: Product[];
  promotions?: PromotionSettings | null;
  returnsRefundsReport: ReturnsRefundsReport;
  safetyCashBuffer?: number;
  supplierPayableReport: SupplierPayableReport;
}): ProjectedCashFlowReport => {
  const dateKeys = Array.from({ length: forecastDays }).map((_, index) => toDateKey(new Date(now.getTime() + index * DAY_MS)));
  const expectedSalesByDate = getExpectedSalesByDate(demandForecastReport, products);
  const payablesByDate = getPayablesByDate(supplierPayableReport, now, dateKeys);
  const expensesByDate = getExpensesByDate(expenses);
  const dailyExpenseAverage = getExpenseAverage(expenses, now);
  const refundExposure = getRefundExposure(returnsRefundsReport);
  const ownerPurchaseAmount = ownerReplenishmentReport.decisions
    .filter((decision) => decision.status === 'approved' || decision.status === 'review')
    .reduce((total, decision) => total + decision.cashCommitment, 0);
  let runningCash = getInitialCash(cashClosurePreview);

  const lines = dateKeys.map<ProjectedCashFlowLine>((dateKey, index) => {
    const date = new Date(now.getTime() + index * DAY_MS);
    const baseExpectedSales = expectedSalesByDate.get(dateKey) ?? 0;
    const campaignLiftAmount = getCampaignLift({ date, dateKey, expectedSales: baseExpectedSales, promotions });
    const expectedSales = baseExpectedSales + campaignLiftAmount;
    const supplierPayablesDue = payablesByDate.get(dateKey) ?? 0;
    const projectedExpenses = Math.max(expensesByDate.get(dateKey) ?? 0, dailyExpenseAverage);
    const lineOwnerPurchaseAmount = index === 0 ? ownerPurchaseAmount : 0;
    const lineRefundExposure = index === 0 ? refundExposure : 0;
    const netCashChange = expectedSales - supplierPayablesDue - projectedExpenses - lineOwnerPurchaseAmount - lineRefundExposure;

    runningCash += netCashChange;

    return {
      campaignLiftAmount: roundMoney(campaignLiftAmount),
      dateKey,
      expectedSales: roundMoney(expectedSales),
      netCashChange: roundMoney(netCashChange),
      ownerPurchaseAmount: roundMoney(lineOwnerPurchaseAmount),
      projectedExpenses: roundMoney(projectedExpenses),
      refundExposure: roundMoney(lineRefundExposure),
      runningCash: roundMoney(runningCash),
      safetyGap: roundMoney(runningCash - safetyCashBuffer),
      supplierPayablesDue: roundMoney(supplierPayablesDue),
      risk: getRisk(runningCash, safetyCashBuffer),
    };
  });
  const minimumCash = Math.min(...lines.map((line) => line.runningCash), getInitialCash(cashClosurePreview));
  const canBuyToday = ownerPurchaseAmount <= 0 || minimumCash >= safetyCashBuffer;

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      canBuyToday,
      committedCashAmount: roundMoney(supplierPayableReport.summary.committedCashFlowAmount + ownerPurchaseAmount + refundExposure),
      endingCash: lines.at(-1)?.runningCash ?? roundMoney(getInitialCash(cashClosurePreview)),
      forecastDays,
      minimumCash: roundMoney(minimumCash),
      recommendedAction: getRecommendedAction({ canBuyToday, minimumCash, safetyCashBuffer }),
      safetyCashBuffer,
      totalCampaignLiftAmount: roundMoney(lines.reduce((total, line) => total + line.campaignLiftAmount, 0)),
      totalExpectedSales: roundMoney(lines.reduce((total, line) => total + line.expectedSales, 0)),
      totalOwnerPurchaseAmount: roundMoney(lines.reduce((total, line) => total + line.ownerPurchaseAmount, 0)),
      totalProjectedExpenses: roundMoney(lines.reduce((total, line) => total + line.projectedExpenses, 0)),
      totalRefundExposure: roundMoney(lines.reduce((total, line) => total + line.refundExposure, 0)),
      totalSupplierPayablesDue: roundMoney(lines.reduce((total, line) => total + line.supplierPayablesDue, 0)),
    },
  };
};
