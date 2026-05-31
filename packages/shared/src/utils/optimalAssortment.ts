import type { Category, Product } from '../types/shop';
import type { AdvancedInventoryReport } from './advancedInventory';
import type { DemandForecastReport } from './demandForecast';
import type { ProductCategoryProfitabilityReport } from './productCategoryProfitability';
import type { SalesCatalogHealthReport } from './salesCatalogHealth';
import type { Supplier360Report } from './supplier360';

export type OptimalAssortmentAction = 'exit' | 'grow' | 'maintain' | 'substitute';
export type OptimalAssortmentRisk = 'green' | 'red' | 'yellow';

export type OptimalAssortmentLine = {
  action: OptimalAssortmentAction;
  actionDetail: string;
  categoryName: string;
  claimImpact: number;
  demandSignal: number;
  marginRate: number;
  productId: string;
  productName: string;
  score: number;
  stockCashTied: number;
  substituteProductName?: string;
  supplierRisk: OptimalAssortmentRisk;
  unitsSold: number;
};

export type OptimalAssortmentCategory = {
  categoryId: string;
  categoryName: string;
  exitCount: number;
  growCount: number;
  maintainCount: number;
  productCount: number;
  substituteCount: number;
};

export type OptimalAssortmentReport = {
  categories: OptimalAssortmentCategory[];
  generatedAt: string;
  lines: OptimalAssortmentLine[];
  summary: {
    averageScore: number;
    exitCount: number;
    growCount: number;
    maintainCount: number;
    productCount: number;
    substituteCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getDemandByProduct = (forecast: DemandForecastReport) =>
  forecast.lines.reduce<Map<string, number>>((totals, line) => {
    totals.set(line.productId, (totals.get(line.productId) ?? 0) + line.expectedDemand);
    return totals;
  }, new Map<string, number>());

const getSupplierRisk = (supplier360Report: Supplier360Report, productName: string): OptimalAssortmentRisk => {
  const supplier = supplier360Report.suppliers.find((line) =>
    line.productNames.some((name) => name.toLowerCase() === productName.toLowerCase()),
  );

  return supplier?.risk ?? 'green';
};

const getSellabilityPenalty = (salesCatalogHealthReport: SalesCatalogHealthReport, productId: string) =>
  salesCatalogHealthReport.lines
    .filter((line) => line.productId === productId)
    .reduce((total, line) => total + (line.severity === 'high' ? 18 : line.severity === 'medium' ? 10 : 4), 0);

const getSubstitute = ({
  categoryId,
  currentProductId,
  profitabilityReport,
  products,
}: {
  categoryId: string;
  currentProductId: string;
  profitabilityReport: ProductCategoryProfitabilityReport;
  products: Product[];
}) => {
  const candidateIds = new Set(
    products
      .filter((product) => product.categoryId === categoryId && product.id !== currentProductId && product.active)
      .map((product) => product.id),
  );

  return profitabilityReport.products
    .filter((line) => candidateIds.has(line.productId) && line.marginRate >= 0.28 && line.recommendation !== 'pause')
    .sort((first, second) => second.netProfit - first.netProfit || second.marginRate - first.marginRate)[0];
};

const getAction = ({
  demandSignal,
  hasSlowRotation,
  marginRate,
  score,
  stockCashTied,
  supplierRisk,
  unitsSold,
}: {
  demandSignal: number;
  hasSlowRotation: boolean;
  marginRate: number;
  score: number;
  stockCashTied: number;
  supplierRisk: OptimalAssortmentRisk;
  unitsSold: number;
}): OptimalAssortmentAction => {
  if (score < 35 || (unitsSold <= 0 && stockCashTied >= 80) || (marginRate < 0.08 && hasSlowRotation)) {
    return 'exit';
  }

  if (supplierRisk === 'red' || marginRate < 0.18 || hasSlowRotation) {
    return 'substitute';
  }

  if (score >= 72 && marginRate >= 0.3 && demandSignal > 0) {
    return 'grow';
  }

  return 'maintain';
};

const getActionDetail = ({
  action,
  substituteProductName,
}: {
  action: OptimalAssortmentAction;
  substituteProductName?: string;
}) => {
  if (action === 'grow') {
    return 'Crecer exhibicion, stock y campana con margen protegido.';
  }

  if (action === 'exit') {
    return 'Salir o liquidar: libera caja y espacio de catalogo.';
  }

  if (action === 'substitute') {
    return substituteProductName
      ? `Sustituir por ${substituteProductName} o renegociar proveedor.`
      : 'Buscar sustituto con mejor margen, proveedor o rotacion.';
  }

  return 'Mantener surtido y revisar cuando cambie demanda o costo.';
};

const compareLines = (first: OptimalAssortmentLine, second: OptimalAssortmentLine) => {
  const rank: Record<OptimalAssortmentAction, number> = { exit: 0, substitute: 1, grow: 2, maintain: 3 };

  return rank[first.action] - rank[second.action] || first.score - second.score || first.productName.localeCompare(second.productName);
};

export const buildOptimalAssortmentReport = ({
  advancedInventoryReport,
  categories = [],
  demandForecastReport,
  now = new Date(),
  productCategoryProfitabilityReport,
  products,
  salesCatalogHealthReport,
  supplier360Report,
}: {
  advancedInventoryReport: AdvancedInventoryReport;
  categories?: Category[];
  demandForecastReport: DemandForecastReport;
  now?: Date;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
  products: Product[];
  salesCatalogHealthReport: SalesCatalogHealthReport;
  supplier360Report: Supplier360Report;
}): OptimalAssortmentReport => {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const demandByProduct = getDemandByProduct(demandForecastReport);
  const inventoryByProduct = new Map(advancedInventoryReport.lines.map((line) => [line.productId, line]));
  const profitabilityByProduct = new Map(productCategoryProfitabilityReport.products.map((line) => [line.productId, line]));
  const lines = products.map<OptimalAssortmentLine>((product) => {
    const profitability = profitabilityByProduct.get(product.id);
    const inventory = inventoryByProduct.get(product.id);
    const marginRate = profitability?.marginRate ?? (product.cost !== undefined && product.price > 0 ? (product.price - product.cost) / product.price : 0);
    const unitsSold = profitability?.unitsSold ?? product.soldCount ?? 0;
    const demandSignal = demandByProduct.get(product.id) ?? 0;
    const stockCashTied = profitability?.stockCashTied ?? roundMoney(product.stock * (product.cost ?? product.price * 0.6));
    const supplierRisk = getSupplierRisk(supplier360Report, product.name);
    const hasSlowRotation = Boolean(inventory?.slowRotationRisk || (inventory?.daysWithoutSale ?? 0) >= 30);
    const sellabilityPenalty = getSellabilityPenalty(salesCatalogHealthReport, product.id);
    const supplierPenalty = supplierRisk === 'red' ? 16 : supplierRisk === 'yellow' ? 8 : 0;
    const marginScore = Math.max(0, Math.min(45, marginRate * 100));
    const demandScore = Math.min(25, demandSignal * 3 + unitsSold * 2);
    const cashPenalty = stockCashTied >= 200 && unitsSold <= 0 ? 18 : stockCashTied >= 100 && unitsSold <= 1 ? 10 : 0;
    const score = Math.max(0, Math.min(100, Math.round(35 + marginScore + demandScore - sellabilityPenalty - supplierPenalty - cashPenalty)));
    const substitute = getSubstitute({
      categoryId: product.categoryId,
      currentProductId: product.id,
      profitabilityReport: productCategoryProfitabilityReport,
      products,
    });
    const action = getAction({
      demandSignal,
      hasSlowRotation,
      marginRate,
      score,
      stockCashTied,
      supplierRisk,
      unitsSold,
    });

    return {
      action,
      actionDetail: getActionDetail({ action, substituteProductName: substitute?.productName }),
      categoryName: categoryById.get(product.categoryId)?.name ?? 'Sin categoria',
      claimImpact: profitability?.claimImpact ?? 0,
      demandSignal,
      marginRate,
      productId: product.id,
      productName: product.name,
      score,
      stockCashTied,
      substituteProductName: substitute?.productName,
      supplierRisk,
      unitsSold,
    };
  }).sort(compareLines);
  const categoriesSummary = [...lines.reduce<Map<string, OptimalAssortmentCategory>>((groups, line) => {
    const product = products.find((item) => item.id === line.productId);
    const categoryId = product?.categoryId ?? 'uncategorized';
    const current = groups.get(categoryId) ?? {
      categoryId,
      categoryName: line.categoryName,
      exitCount: 0,
      growCount: 0,
      maintainCount: 0,
      productCount: 0,
      substituteCount: 0,
    };

    groups.set(categoryId, {
      ...current,
      exitCount: current.exitCount + (line.action === 'exit' ? 1 : 0),
      growCount: current.growCount + (line.action === 'grow' ? 1 : 0),
      maintainCount: current.maintainCount + (line.action === 'maintain' ? 1 : 0),
      productCount: current.productCount + 1,
      substituteCount: current.substituteCount + (line.action === 'substitute' ? 1 : 0),
    });

    return groups;
  }, new Map()).values()].sort((first, second) =>
    second.exitCount + second.substituteCount - (first.exitCount + first.substituteCount) ||
    first.categoryName.localeCompare(second.categoryName),
  );

  return {
    categories: categoriesSummary,
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageScore: lines.length > 0 ? Math.round(lines.reduce((total, line) => total + line.score, 0) / lines.length) : 0,
      exitCount: lines.filter((line) => line.action === 'exit').length,
      growCount: lines.filter((line) => line.action === 'grow').length,
      maintainCount: lines.filter((line) => line.action === 'maintain').length,
      productCount: lines.length,
      substituteCount: lines.filter((line) => line.action === 'substitute').length,
    },
  };
};
