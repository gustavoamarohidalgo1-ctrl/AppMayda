import type { Product } from '../types/shop';
import type { AdvancedInventoryLine, AdvancedInventoryReport } from './advancedInventory';
import type { DemandForecastLine, DemandForecastReport } from './demandForecast';
import type { SupplierPayableLine, SupplierPayableReport } from './supplierAccountsPayable';
import type { Supplier360Line, Supplier360Report } from './supplier360';

export type IntelligentPurchaseUrgency = 'critical' | 'planned' | 'watch';
export type IntelligentPurchasePaymentTiming = 'after_receipt' | 'now' | 'split_payment';

export type IntelligentPurchaseLine = {
  availableStock: number;
  cashCommitment: number;
  forecastDemand: number;
  marginRate: number;
  payableRisk: 'clear' | 'due' | 'overdue';
  preferredPaymentTiming: IntelligentPurchasePaymentTiming;
  productId: string;
  productName: string;
  reason: string;
  recommendedQuantity: number;
  recommendedSupplierName: string;
  stockRisk: AdvancedInventoryLine['stockoutRisk'];
  supplierRisk: Supplier360Line['risk'] | 'unknown';
  urgency: IntelligentPurchaseUrgency;
};

export type IntelligentPurchasingReport = {
  generatedAt: string;
  lines: IntelligentPurchaseLine[];
  summary: {
    cashCommitment: number;
    criticalCount: number;
    lineCount: number;
    payableDebtAmount: number;
    plannedCount: number;
    recommendedQuantity: number;
    supplierRiskCount: number;
    topSupplierName?: string;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;

const getForecastByProduct = (lines: DemandForecastLine[]) =>
  lines.reduce<Map<string, { critical: boolean; demand: number; recommendedQuantity: number }>>((groups, line) => {
    const current = groups.get(line.productId) ?? { critical: false, demand: 0, recommendedQuantity: 0 };

    groups.set(line.productId, {
      critical: current.critical || line.risk === 'critical',
      demand: current.demand + line.expectedDemand,
      recommendedQuantity: Math.max(current.recommendedQuantity, line.recommendedPurchaseQuantity),
    });

    return groups;
  }, new Map<string, { critical: boolean; demand: number; recommendedQuantity: number }>());

const getProductMarginRate = (product: Product, fallbackMargin: number) => {
  const cost = product.cost ?? product.price * Math.max(0, 1 - fallbackMargin);

  if (product.price <= 0) {
    return 0;
  }

  return roundRate((product.price - cost) / product.price);
};

const findSupplier = (
  supplierName: string | undefined,
  supplier360Report: Supplier360Report,
) => {
  if (!supplierName) {
    return supplier360Report.suppliers[0];
  }

  return supplier360Report.suppliers.find((supplier) => supplier.supplierName === supplierName) ?? supplier360Report.suppliers[0];
};

const findPayable = (
  supplierName: string,
  supplierPayableReport: SupplierPayableReport,
) => supplierPayableReport.suppliers.find((supplier) => supplier.supplierName === supplierName);

const getPayableRisk = (payable: SupplierPayableLine | undefined): IntelligentPurchaseLine['payableRisk'] => {
  if (!payable || payable.pendingAmount <= 0) {
    return 'clear';
  }

  if (payable.overdueAmount > 0) {
    return 'overdue';
  }

  return 'due';
};

const getPaymentTiming = ({
  payableRisk,
  supplierRisk,
  urgency,
}: {
  payableRisk: IntelligentPurchaseLine['payableRisk'];
  supplierRisk: IntelligentPurchaseLine['supplierRisk'];
  urgency: IntelligentPurchaseUrgency;
}): IntelligentPurchasePaymentTiming => {
  if (payableRisk === 'overdue' || supplierRisk === 'red') {
    return 'split_payment';
  }

  if (urgency === 'critical' && payableRisk === 'clear') {
    return 'now';
  }

  return 'after_receipt';
};

const getReason = ({
  forecastDemand,
  payableRisk,
  recommendedQuantity,
  stockRisk,
  supplierRisk,
}: {
  forecastDemand: number;
  payableRisk: IntelligentPurchaseLine['payableRisk'];
  recommendedQuantity: number;
  stockRisk: AdvancedInventoryLine['stockoutRisk'];
  supplierRisk: IntelligentPurchaseLine['supplierRisk'];
}) => {
  if (stockRisk === 'critical') {
    return `Quiebre probable: comprar ${recommendedQuantity} y asegurar recepcion.`;
  }

  if (forecastDemand > 0 && recommendedQuantity > 0) {
    return `Forecast demanda ${forecastDemand}; cubrir compra sugerida sin duplicar pendientes.`;
  }

  if (supplierRisk === 'red' || payableRisk === 'overdue') {
    return 'Comprar con condicion de pago controlada por riesgo de proveedor o deuda.';
  }

  return 'Mantener en observacion hasta que forecast o stock pidan reposicion.';
};

const buildLine = ({
  fallbackMargin,
  forecast,
  inventoryLine,
  product,
  supplier360Report,
  supplierPayableReport,
}: {
  fallbackMargin: number;
  forecast?: { critical: boolean; demand: number; recommendedQuantity: number };
  inventoryLine?: AdvancedInventoryLine;
  product: Product;
  supplier360Report: Supplier360Report;
  supplierPayableReport: SupplierPayableReport;
}): IntelligentPurchaseLine => {
  const availableStock = inventoryLine?.availableStock ?? product.stock;
  const pendingPurchaseQuantity = inventoryLine?.pendingPurchaseQuantity ?? 0;
  const stockGap = Math.max(0, (product.minStock ?? 5) - availableStock);
  const grossRecommendedQuantity = Math.max(
    inventoryLine?.recommendedPurchaseQuantity ?? 0,
    forecast?.recommendedQuantity ?? 0,
    stockGap,
  );
  const recommendedQuantity = Math.max(0, grossRecommendedQuantity - pendingPurchaseQuantity);
  const stockRisk = inventoryLine?.stockoutRisk ?? (availableStock <= (product.minStock ?? 5) ? 'warning' : 'healthy');
  const urgency: IntelligentPurchaseUrgency =
    stockRisk === 'critical' || forecast?.critical
      ? 'critical'
      : recommendedQuantity > 0
        ? 'planned'
        : 'watch';
  const supplier = findSupplier(inventoryLine?.recommendedSupplierName, supplier360Report);
  const supplierName = inventoryLine?.recommendedSupplierName ?? supplier?.supplierName ?? 'Proveedor por definir';
  const payable = findPayable(supplierName, supplierPayableReport);
  const payableRisk = getPayableRisk(payable);
  const supplierRisk = supplier?.risk ?? 'unknown';
  const preferredPaymentTiming = getPaymentTiming({ payableRisk, supplierRisk, urgency });
  const unitCost = product.cost ?? product.price * Math.max(0, 1 - fallbackMargin);
  const forecastDemand = forecast?.demand ?? 0;

  return {
    availableStock,
    cashCommitment: roundMoney(recommendedQuantity * unitCost),
    forecastDemand,
    marginRate: getProductMarginRate(product, fallbackMargin),
    payableRisk,
    preferredPaymentTiming,
    productId: product.id,
    productName: product.name,
    reason: getReason({ forecastDemand, payableRisk, recommendedQuantity, stockRisk, supplierRisk }),
    recommendedQuantity,
    recommendedSupplierName: supplierName,
    stockRisk,
    supplierRisk,
    urgency,
  };
};

const compareLines = (first: IntelligentPurchaseLine, second: IntelligentPurchaseLine) => {
  const urgencyRank: Record<IntelligentPurchaseUrgency, number> = { critical: 0, planned: 1, watch: 2 };

  if (urgencyRank[first.urgency] !== urgencyRank[second.urgency]) {
    return urgencyRank[first.urgency] - urgencyRank[second.urgency];
  }

  return second.cashCommitment - first.cashCommitment || first.productName.localeCompare(second.productName);
};

export const buildIntelligentPurchasingReport = ({
  advancedInventoryReport,
  demandForecastReport,
  fallbackMargin = 0.3,
  now = new Date(),
  products,
  supplier360Report,
  supplierPayableReport,
}: {
  advancedInventoryReport: AdvancedInventoryReport;
  demandForecastReport: DemandForecastReport;
  fallbackMargin?: number;
  now?: Date;
  products: Product[];
  supplier360Report: Supplier360Report;
  supplierPayableReport: SupplierPayableReport;
}): IntelligentPurchasingReport => {
  const forecastByProduct = getForecastByProduct(demandForecastReport.lines);
  const inventoryByProduct = new Map(advancedInventoryReport.lines.map((line) => [line.productId, line]));
  const lines = products
    .filter((product) => product.active)
    .map((product) => buildLine({
      fallbackMargin,
      forecast: forecastByProduct.get(product.id),
      inventoryLine: inventoryByProduct.get(product.id),
      product,
      supplier360Report,
      supplierPayableReport,
    }))
    .filter((line) => line.urgency !== 'watch' || line.supplierRisk === 'red' || line.payableRisk === 'overdue')
    .sort(compareLines);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      cashCommitment: roundMoney(lines.reduce((total, line) => total + line.cashCommitment, 0)),
      criticalCount: lines.filter((line) => line.urgency === 'critical').length,
      lineCount: lines.length,
      payableDebtAmount: supplierPayableReport.summary.pendingAmount,
      plannedCount: lines.filter((line) => line.urgency === 'planned').length,
      recommendedQuantity: lines.reduce((total, line) => total + line.recommendedQuantity, 0),
      supplierRiskCount: lines.filter((line) => line.supplierRisk === 'red' || line.supplierRisk === 'yellow').length,
      topSupplierName: supplier360Report.summary.topSupplierName,
    },
  };
};
