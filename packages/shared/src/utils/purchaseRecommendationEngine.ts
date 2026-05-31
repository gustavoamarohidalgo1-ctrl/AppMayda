import type { IntelligentPurchaseLine, IntelligentPurchasingReport } from './intelligentPurchasing';

export type PurchaseRecommendationDecision = 'buy_now' | 'blocked_by_budget' | 'schedule' | 'watch';

export type PurchaseRecommendationLine = {
  cashCommitment: number;
  decision: PurchaseRecommendationDecision;
  id: string;
  marginRate: number;
  productId: string;
  productName: string;
  reason: string;
  recommendedQuantity: number;
  supplierName: string;
  urgency: IntelligentPurchaseLine['urgency'];
};

export type PurchaseRecommendationRun = {
  budgetLimit: number;
  generatedAt: string;
  lines: PurchaseRecommendationLine[];
  summary: {
    blockedByBudgetCount: number;
    buyNowCount: number;
    plannedSpend: number;
    recommendedQuantity: number;
    scheduleCount: number;
    watchCount: number;
  };
};

const getDecision = ({
  remainingBudget,
  line,
}: {
  line: IntelligentPurchaseLine;
  remainingBudget: number;
}): PurchaseRecommendationDecision => {
  if (line.recommendedQuantity <= 0) {
    return 'watch';
  }

  if (line.urgency === 'critical' && line.cashCommitment <= remainingBudget) {
    return 'buy_now';
  }

  if (line.cashCommitment > remainingBudget) {
    return 'blocked_by_budget';
  }

  return 'schedule';
};

export const buildPurchaseRecommendationRun = ({
  cashAvailable,
  generatedAt = new Date().toISOString(),
  maxBudgetRate = 0.6,
  report,
}: {
  cashAvailable: number;
  generatedAt?: string;
  maxBudgetRate?: number;
  report: IntelligentPurchasingReport;
}): PurchaseRecommendationRun => {
  const budgetLimit = Math.max(0, cashAvailable * Math.max(0, Math.min(1, maxBudgetRate)));
  let reservedBudget = 0;
  const lines = report.lines.map<PurchaseRecommendationLine>((line) => {
    const remainingBudget = Math.max(0, budgetLimit - reservedBudget);
    const decision = getDecision({ line, remainingBudget });

    if (decision === 'buy_now' || decision === 'schedule') {
      reservedBudget += line.cashCommitment;
    }

    return {
      cashCommitment: line.cashCommitment,
      decision,
      id: `purchase-recommendation-${line.productId}`,
      marginRate: line.marginRate,
      productId: line.productId,
      productName: line.productName,
      reason:
        decision === 'blocked_by_budget'
          ? `Necesita S/ ${line.cashCommitment.toFixed(2)} y quedan S/ ${remainingBudget.toFixed(2)} de presupuesto.`
          : line.reason,
      recommendedQuantity: line.recommendedQuantity,
      supplierName: line.recommendedSupplierName,
      urgency: line.urgency,
    };
  });

  return {
    budgetLimit,
    generatedAt,
    lines,
    summary: {
      blockedByBudgetCount: lines.filter((line) => line.decision === 'blocked_by_budget').length,
      buyNowCount: lines.filter((line) => line.decision === 'buy_now').length,
      plannedSpend: lines
        .filter((line) => line.decision === 'buy_now' || line.decision === 'schedule')
        .reduce((total, line) => total + line.cashCommitment, 0),
      recommendedQuantity: lines.reduce((total, line) => total + line.recommendedQuantity, 0),
      scheduleCount: lines.filter((line) => line.decision === 'schedule').length,
      watchCount: lines.filter((line) => line.decision === 'watch').length,
    },
  };
};
