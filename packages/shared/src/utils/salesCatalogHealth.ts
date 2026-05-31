import type { AdminOrder } from '../services/adminOrderService';
import type { PromotionSettings } from '../services/promotionService';
import type { Category, Product } from '../types/shop';
import type { CatalogQualityReport } from './catalogQuality';
import type { PricingGuardReport } from './pricingMargin';

export type SalesCatalogHealthIssueType =
  | 'active_no_stock'
  | 'category_not_converting'
  | 'combo_unavailable'
  | 'hidden_high_demand'
  | 'high_margin_bad_presentation'
  | 'promo_without_stock'
  | 'slow_cash_tied';
export type SalesCatalogHealthSeverity = 'high' | 'low' | 'medium';

export type SalesCatalogHealthLine = {
  cashTiedAmount: number;
  issueType: SalesCatalogHealthIssueType;
  productId?: string;
  productName: string;
  recommendation: string;
  salesSignal: string;
  severity: SalesCatalogHealthSeverity;
};

export type SalesCatalogHealthReport = {
  generatedAt: string;
  lines: SalesCatalogHealthLine[];
  summary: {
    blockedSellabilityCount: number;
    cashTiedAmount: number;
    categoryRiskCount: number;
    comboRiskCount: number;
    hiddenDemandCount: number;
    noStockCount: number;
    presentationIssueCount: number;
    promoRiskCount: number;
    sellableScore: number;
    slowCashTiedCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getSoldQuantityByProduct = (orders: AdminOrder[]) =>
  orders.reduce<Map<string, number>>((totals, order) => {
    if (order.status === 'cancelled') {
      return totals;
    }

    order.items.forEach((item) => {
      totals.set(item.productId, (totals.get(item.productId) ?? 0) + Math.max(0, item.quantity));
    });

    return totals;
  }, new Map<string, number>());

const getRevenueByCategory = (orders: AdminOrder[], productsById: Map<string, Product>) =>
  orders.reduce<Map<string, number>>((totals, order) => {
    if (order.status === 'cancelled') {
      return totals;
    }

    order.items.forEach((item) => {
      const product = productsById.get(item.productId);
      const categoryId = product?.categoryId;

      if (!categoryId) {
        return;
      }

      totals.set(categoryId, (totals.get(categoryId) ?? 0) + item.price * item.quantity);
    });

    return totals;
  }, new Map<string, number>());

const hasPresentationIssue = (product: Product, catalogQualityReport: CatalogQualityReport) =>
  catalogQualityReport.lines.some((line) =>
    line.productId === product.id &&
    (line.issueType === 'broken_image' || line.issueType === 'text_inconsistent'),
  );

const getMarginRate = (product: Product, pricingGuardReport: PricingGuardReport) =>
  pricingGuardReport.lines.find((line) => line.productId === product.id)?.marginRate ??
  (product.cost !== undefined && product.price > 0 ? (product.price - product.cost) / product.price : null);

const compareLines = (first: SalesCatalogHealthLine, second: SalesCatalogHealthLine) => {
  const rank: Record<SalesCatalogHealthSeverity, number> = { high: 0, medium: 1, low: 2 };

  return rank[first.severity] - rank[second.severity] || second.cashTiedAmount - first.cashTiedAmount || first.productName.localeCompare(second.productName);
};

export const buildSalesCatalogHealthReport = ({
  catalogQualityReport,
  categories = [],
  now = new Date(),
  orders = [],
  pricingGuardReport,
  products,
  promotions,
}: {
  catalogQualityReport: CatalogQualityReport;
  categories?: Category[];
  now?: Date;
  orders?: AdminOrder[];
  pricingGuardReport: PricingGuardReport;
  products: Product[];
  promotions?: PromotionSettings | null;
}): SalesCatalogHealthReport => {
  const soldByProduct = getSoldQuantityByProduct(orders);
  const productsById = new Map(products.map((product) => [product.id, product]));
  const revenueByCategory = getRevenueByCategory(orders, productsById);
  const activeProducts = products.filter((product) => product.active);
  const offerProductIds = new Set([
    ...(promotions?.offerProductIds ?? []),
    ...(promotions?.featuredProductIds ?? []),
  ]);
  const lines: SalesCatalogHealthLine[] = [];

  activeProducts
    .filter((product) => product.stock <= 0)
    .forEach((product) => {
      lines.push({
        cashTiedAmount: 0,
        issueType: 'active_no_stock',
        productId: product.id,
        productName: product.name,
        recommendation: 'Ocultar, sustituir o comprar antes de empujar demanda.',
        salesSignal: 'Activo sin stock real.',
        severity: 'high',
      });
    });

  products
    .filter((product) => !product.active && ((soldByProduct.get(product.id) ?? product.soldCount ?? 0) >= 4))
    .forEach((product) => {
      lines.push({
        cashTiedAmount: 0,
        issueType: 'hidden_high_demand',
        productId: product.id,
        productName: product.name,
        recommendation: 'Revisar por que esta oculto y reactivar si hay stock/margen.',
        salesSignal: `${soldByProduct.get(product.id) ?? product.soldCount ?? 0} venta(s) historicas.`,
        severity: 'high',
      });
    });

  activeProducts
    .filter((product) => {
      const marginRate = getMarginRate(product, pricingGuardReport);

      return (marginRate ?? 0) >= 0.45 && hasPresentationIssue(product, catalogQualityReport);
    })
    .forEach((product) => {
      lines.push({
        cashTiedAmount: 0,
        issueType: 'high_margin_bad_presentation',
        productId: product.id,
        productName: product.name,
        recommendation: 'Arreglar foto, texto y tarjeta: buen margen merece mejor conversion.',
        salesSignal: `Margen ${Math.round((getMarginRate(product, pricingGuardReport) ?? 0) * 100)}%.`,
        severity: 'medium',
      });
    });

  activeProducts
    .filter((product) => product.stock > 0 && (soldByProduct.get(product.id) ?? product.soldCount ?? 0) <= 0)
    .forEach((product) => {
      const cashTiedAmount = roundMoney(product.stock * (product.cost ?? product.price * 0.6));

      if (cashTiedAmount < 50) {
        return;
      }

      lines.push({
        cashTiedAmount,
        issueType: 'slow_cash_tied',
        productId: product.id,
        productName: product.name,
        recommendation: 'Liquidar, cambiar ubicacion o armar combo con margen protegido.',
        salesSignal: `Stock ${product.stock} sin ventas y caja inmovilizada ${cashTiedAmount}.`,
        severity: 'medium',
      });
    });

  [...offerProductIds]
    .map((productId) => productsById.get(productId))
    .filter((product): product is Product => Boolean(product))
    .filter((product) => !product.active || product.stock <= (product.minStock ?? 5))
    .forEach((product) => {
      lines.push({
        cashTiedAmount: 0,
        issueType: 'promo_without_stock',
        productId: product.id,
        productName: product.name,
        recommendation: 'Pausar promo o reponer antes de mostrarlo como oferta/destacado.',
        salesSignal: `Promo con stock ${product.stock}.`,
        severity: 'high',
      });
    });

  (promotions?.combos ?? [])
    .filter((combo) => combo.active)
    .forEach((combo) => {
      const comboProducts = combo.productIds.map((productId) => productsById.get(productId)).filter((product): product is Product => Boolean(product));
      const unavailable = comboProducts.filter((product) => !product.active || product.stock <= 0);

      if (unavailable.length === 0) {
        return;
      }

      lines.push({
        cashTiedAmount: 0,
        issueType: 'combo_unavailable',
        productName: combo.name,
        recommendation: 'Pausar combo o reemplazar productos sin disponibilidad.',
        salesSignal: `${unavailable.map((product) => product.name).join(', ')} no vendible(s).`,
        severity: 'high',
      });
    });

  categories.forEach((category) => {
    const categoryActiveProducts = activeProducts.filter((product) => product.categoryId === category.id);
    const categoryRevenue = revenueByCategory.get(category.id) ?? 0;

    if (categoryActiveProducts.length >= 2 && categoryRevenue <= 0) {
      lines.push({
        cashTiedAmount: roundMoney(categoryActiveProducts.reduce((total, product) => total + product.stock * (product.cost ?? 0), 0)),
        issueType: 'category_not_converting',
        productName: category.name,
        recommendation: 'Revisar orden, fotos, precios y si la categoria debe seguir visible.',
        salesSignal: `${categoryActiveProducts.length} producto(s) activos sin venta asociada.`,
        severity: 'low',
      });
    }
  });

  const sortedLines = lines.sort(compareLines);
  const blockedSellabilityCount = sortedLines.filter((line) => line.severity === 'high').length;
  const sellableScore = Math.max(0, 100 - blockedSellabilityCount * 12 - sortedLines.filter((line) => line.severity === 'medium').length * 6);

  return {
    generatedAt: now.toISOString(),
    lines: sortedLines,
    summary: {
      blockedSellabilityCount,
      cashTiedAmount: roundMoney(sortedLines.reduce((total, line) => total + line.cashTiedAmount, 0)),
      categoryRiskCount: sortedLines.filter((line) => line.issueType === 'category_not_converting').length,
      comboRiskCount: sortedLines.filter((line) => line.issueType === 'combo_unavailable').length,
      hiddenDemandCount: sortedLines.filter((line) => line.issueType === 'hidden_high_demand').length,
      noStockCount: sortedLines.filter((line) => line.issueType === 'active_no_stock').length,
      presentationIssueCount: sortedLines.filter((line) => line.issueType === 'high_margin_bad_presentation').length,
      promoRiskCount: sortedLines.filter((line) => line.issueType === 'promo_without_stock').length,
      sellableScore,
      slowCashTiedCount: sortedLines.filter((line) => line.issueType === 'slow_cash_tied').length,
    },
  };
};
