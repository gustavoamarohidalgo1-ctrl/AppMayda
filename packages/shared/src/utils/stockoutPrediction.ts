import type { AdvancedInventoryReport } from './advancedInventory';

export type StockoutPredictionRisk = 'critical' | 'warning';

export type StockoutPredictionLine = {
  actionLabel: string;
  availableStock: number;
  daysLabel: string;
  detail: string;
  productId: string;
  productName: string;
  predictedStockoutDays: number | null;
  recommendedPurchaseQuantity: number;
  recommendedSupplierName?: string;
  risk: StockoutPredictionRisk;
  soldLast30Days: number;
};

export type StockoutPredictionReport = {
  generatedAt: string;
  lines: StockoutPredictionLine[];
  summary: {
    criticalCount: number;
    forecastedCount: number;
    recommendedPurchaseQuantity: number;
    warningCount: number;
  };
};

const getDaysLabel = (days: number | null) => {
  if (days === null) {
    return 'sin prediccion';
  }

  if (days <= 0) {
    return 'se acaba hoy';
  }

  if (days === 1) {
    return 'se acaba manana';
  }

  return `se acaba en ${days} dias`;
};

const getActionLabel = (risk: StockoutPredictionRisk) =>
  risk === 'critical' ? 'Comprar hoy' : 'Programar compra';

export const buildStockoutPredictionReport = ({
  advancedInventoryReport,
  horizonDays = 14,
  now = new Date(),
}: {
  advancedInventoryReport: AdvancedInventoryReport;
  horizonDays?: number;
  now?: Date;
}): StockoutPredictionReport => {
  const lines = advancedInventoryReport.lines
    .filter((line) =>
      line.stockoutRisk !== 'healthy' ||
      (line.predictedStockoutDays !== null && line.predictedStockoutDays <= horizonDays),
    )
    .map<StockoutPredictionLine>((line) => {
      const risk: StockoutPredictionRisk =
        line.stockoutRisk === 'critical' ||
        line.availableStock <= 0 ||
        (line.predictedStockoutDays !== null && line.predictedStockoutDays <= 2)
          ? 'critical'
          : 'warning';

      return {
        actionLabel: getActionLabel(risk),
        availableStock: line.availableStock,
        daysLabel: getDaysLabel(line.predictedStockoutDays),
        detail: `${line.productName}: ${getDaysLabel(line.predictedStockoutDays)} con ${line.availableStock} disponibles y ${line.soldLast30Days} vendidos en 30 dias.`,
        productId: line.productId,
        productName: line.productName,
        predictedStockoutDays: line.predictedStockoutDays,
        recommendedPurchaseQuantity: line.recommendedPurchaseQuantity,
        recommendedSupplierName: line.recommendedSupplierName,
        risk,
        soldLast30Days: line.soldLast30Days,
      };
    })
    .sort((first, second) => {
      const riskRank: Record<StockoutPredictionRisk, number> = { critical: 2, warning: 1 };

      if (riskRank[first.risk] !== riskRank[second.risk]) {
        return riskRank[second.risk] - riskRank[first.risk];
      }

      const firstDays = first.predictedStockoutDays ?? Number.POSITIVE_INFINITY;
      const secondDays = second.predictedStockoutDays ?? Number.POSITIVE_INFINITY;

      return firstDays - secondDays ||
        second.recommendedPurchaseQuantity - first.recommendedPurchaseQuantity ||
        first.productName.localeCompare(second.productName);
    });

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      criticalCount: lines.filter((line) => line.risk === 'critical').length,
      forecastedCount: lines.length,
      recommendedPurchaseQuantity: lines.reduce((total, line) => total + line.recommendedPurchaseQuantity, 0),
      warningCount: lines.filter((line) => line.risk === 'warning').length,
    },
  };
};
