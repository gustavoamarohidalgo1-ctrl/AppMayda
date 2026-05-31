import type { CashClosure } from '../services/cashCloseService';
import type { InventoryBatchExpiryReport } from './inventoryBatchExpiry';
import type { LossShrinkageReport } from './lossShrinkage';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { PricingGuardReport } from './pricingMargin';
import type { StockoutPredictionReport } from './stockoutPrediction';

export type BusinessHealthTone = 'green' | 'red' | 'yellow';
export type BusinessHealthSignalKey =
  | 'cash'
  | 'claims'
  | 'deliveries'
  | 'expiry'
  | 'margin'
  | 'payments'
  | 'sales'
  | 'stock';

export type BusinessHealthSignal = {
  detail: string;
  key: BusinessHealthSignalKey;
  label: string;
  score: number;
  tone: BusinessHealthTone;
};

export type BusinessHealthScoreReport = {
  generatedAt: string;
  headline: string;
  score: number;
  signals: BusinessHealthSignal[];
  summary: {
    criticalSignalCount: number;
    strongestSignal?: BusinessHealthSignalKey;
    warningSignalCount: number;
    weakestSignal?: BusinessHealthSignalKey;
  };
  tone: BusinessHealthTone;
};

const clampScore = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

const getTone = (score: number): BusinessHealthTone => {
  if (score < 60) {
    return 'red';
  }

  if (score < 80) {
    return 'yellow';
  }

  return 'green';
};

const createSignal = ({
  detail,
  key,
  label,
  score,
}: Omit<BusinessHealthSignal, 'score' | 'tone'> & { score: number }): BusinessHealthSignal => {
  const normalizedScore = clampScore(score);

  return {
    detail,
    key,
    label,
    score: normalizedScore,
    tone: getTone(normalizedScore),
  };
};

export const buildBusinessHealthScoreReport = ({
  cashCloseStats,
  cashClosurePreview,
  claimOpenCount,
  dashboardStats,
  delayedOrderCount,
  inventoryBatchExpiryReport,
  lossShrinkageReport,
  now = new Date(),
  paymentReconciliationReport,
  pricingGuardReport,
  readyDeliveryCount,
  stockoutPredictionReport,
}: {
  cashCloseStats: {
    netExpectedTotal: number;
    paidTotal: number;
    pendingCashTotal: number;
  };
  cashClosurePreview: CashClosure;
  claimOpenCount: number;
  dashboardStats: {
    activeOrders: number;
    ordersToday: number;
    salesToday: number;
  };
  delayedOrderCount: number;
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  lossShrinkageReport: LossShrinkageReport;
  now?: Date;
  paymentReconciliationReport: PaymentReconciliationReport;
  pricingGuardReport: PricingGuardReport;
  readyDeliveryCount: number;
  stockoutPredictionReport: StockoutPredictionReport;
}): BusinessHealthScoreReport => {
  const cashDifference = Math.abs(cashClosurePreview.difference);
  const pendingCashRate = cashCloseStats.netExpectedTotal > 0
    ? cashCloseStats.pendingCashTotal / cashCloseStats.netExpectedTotal
    : 0;
  const averageMargin = pricingGuardReport.summary.averageMarginRate;
  const marginFloor = pricingGuardReport.summary.minMarginRate;
  const marginScore = Math.min(
    averageMargin < marginFloor ? 45 : averageMargin < marginFloor + 0.05 ? 70 : 100,
    100 - pricingGuardReport.summary.blockedCount * 18 - pricingGuardReport.summary.reviewCount * 6,
  );
  const paymentIssueCount = paymentReconciliationReport.issueCount + paymentReconciliationReport.needsReviewCount;
  const stockScore = stockoutPredictionReport.summary.criticalCount > 0
    ? Math.max(25, 70 - stockoutPredictionReport.summary.criticalCount * 12)
    : stockoutPredictionReport.summary.warningCount > 0
      ? Math.max(70, 90 - stockoutPredictionReport.summary.warningCount * 3)
      : 100;
  const expiryScore = inventoryBatchExpiryReport.summary.expiredBlockedCount > 0
    ? 40
    : inventoryBatchExpiryReport.summary.expiringSoonCount > 0
      ? Math.max(55, 80 - inventoryBatchExpiryReport.summary.expiringSoonCount * 5)
      : inventoryBatchExpiryReport.summary.cashAtRisk > 0
        ? 85
        : 100;

  const signals: BusinessHealthSignal[] = [
    createSignal({
      detail: `${dashboardStats.ordersToday} pedido(s), ${dashboardStats.activeOrders} activo(s).`,
      key: 'sales',
      label: 'Ventas',
      score: dashboardStats.ordersToday > 0 ? 100 : dashboardStats.salesToday > 0 ? 90 : dashboardStats.activeOrders > 0 ? 70 : 50,
    }),
    createSignal({
      detail: `${Math.round(averageMargin * 100)}% margen promedio, ${pricingGuardReport.summary.blockedCount} bloqueado(s).`,
      key: 'margin',
      label: 'Margen',
      score: marginScore,
    }),
    createSignal({
      detail: `Diferencia S/ ${cashDifference.toFixed(2)}, pendiente efectivo ${Math.round(pendingCashRate * 100)}%.`,
      key: 'cash',
      label: 'Caja',
      score: cashDifference >= 50 ? 35 : cashDifference >= 20 ? 55 : cashDifference > 0 ? 75 : 100 - pendingCashRate * 20,
    }),
    createSignal({
      detail: `${claimOpenCount} reclamo(s) abiertos o en revision.`,
      key: 'claims',
      label: 'Reclamos',
      score: claimOpenCount >= 5 ? 35 : claimOpenCount >= 3 ? 55 : claimOpenCount > 0 ? 75 : 100,
    }),
    createSignal({
      detail: `${stockoutPredictionReport.summary.criticalCount} critico(s), ${stockoutPredictionReport.summary.warningCount} en alerta.`,
      key: 'stock',
      label: 'Stock',
      score: stockScore,
    }),
    createSignal({
      detail: `${inventoryBatchExpiryReport.summary.expiredBlockedCount} vencido(s), ${inventoryBatchExpiryReport.summary.expiringSoonCount} por vencer.`,
      key: 'expiry',
      label: 'Vencimientos',
      score: expiryScore,
    }),
    createSignal({
      detail: `${delayedOrderCount} atrasado(s), ${readyDeliveryCount} delivery(s) listos.`,
      key: 'deliveries',
      label: 'Entregas',
      score: delayedOrderCount >= 3 || readyDeliveryCount >= 6
        ? 40
        : delayedOrderCount > 0 || readyDeliveryCount >= 3
          ? 65
          : readyDeliveryCount > 0
            ? 85
            : 100,
    }),
    createSignal({
      detail: `${paymentReconciliationReport.issueCount} alerta(s), ${paymentReconciliationReport.needsReviewCount} por revisar.`,
      key: 'payments',
      label: 'Pagos',
      score: paymentIssueCount >= 5
        ? 35
        : paymentIssueCount >= 3
          ? 55
          : paymentIssueCount > 0
            ? 75
            : 100,
    }),
  ];
  const lossPenalty = Math.min(12, Math.round(lossShrinkageReport.summary.totalLossAmount / 50));
  const score = clampScore(
    signals.reduce((total, signal) => total + signal.score, 0) / signals.length - lossPenalty,
  );
  const sortedByScore = [...signals].sort((first, second) => first.score - second.score || first.label.localeCompare(second.label));
  const tone = getTone(score);

  return {
    generatedAt: now.toISOString(),
    headline:
      tone === 'red'
        ? 'Negocio en riesgo: corrige los puntos rojos antes de empujar ventas.'
        : tone === 'yellow'
          ? 'Negocio estable con frentes que requieren seguimiento hoy.'
          : 'Negocio sano para operar y crecer hoy.',
    score,
    signals,
    summary: {
      criticalSignalCount: signals.filter((signal) => signal.tone === 'red').length,
      strongestSignal: [...sortedByScore].reverse()[0]?.key,
      warningSignalCount: signals.filter((signal) => signal.tone === 'yellow').length,
      weakestSignal: sortedByScore[0]?.key,
    },
    tone,
  };
};
