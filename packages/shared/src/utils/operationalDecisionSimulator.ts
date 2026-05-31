import type { AdminOrder } from '../services/adminOrderService';
import type { Product } from '../types/shop';
import { calculateMarginRate, calculateMinimumPriceForMargin } from './pricingMargin';
import type { PurchaseEntry } from './purchasePlanning';
import { normalizePurchaseEntry, sortPurchaseEntries } from './purchasePlanning';
import type { StoreTransferSuggestion } from './multiStoreOperations';

export type OperationalDecisionKind =
  | 'cash_close_difference'
  | 'price_change'
  | 'promotion_discount'
  | 'purchase_order'
  | 'store_transfer';

export type OperationalDecisionRisk = 'green' | 'red' | 'yellow';

export type OperationalDecisionScenario = {
  assumption: string;
  cashImpact: number;
  id: string;
  kind: OperationalDecisionKind;
  marginAfter: number | null;
  marginBefore: number | null;
  recommendation: string;
  risk: OperationalDecisionRisk;
  stockImpact: number;
  title: string;
};

export type OperationalDecisionSimulationReport = {
  scenarios: OperationalDecisionScenario[];
  summary: {
    cashAtRisk: number;
    marginRiskCount: number;
    redRiskCount: number;
    scenarioCount: number;
    stockUnitsMoved: number;
    yellowRiskCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getProductCost = (product: Product, purchases: PurchaseEntry[], fallbackMargin: number) => {
  if (product.cost !== undefined) {
    return product.cost;
  }

  const latestPurchase = sortPurchaseEntries(
    purchases
      .map(normalizePurchaseEntry)
      .filter((entry) => entry.productId === product.id && entry.status === 'received' && entry.unitCost > 0),
  )[0];

  return latestPurchase?.unitCost ?? product.price * (1 - fallbackMargin);
};

const getTopProductBySales = (products: Product[], orders: AdminOrder[]) => {
  const quantityByProductId = orders.reduce<Record<string, number>>((totals, order) => {
    if (order.status === 'cancelled') {
      return totals;
    }

    order.items.forEach((item) => {
      totals[item.productId] = (totals[item.productId] ?? 0) + item.quantity;
    });

    return totals;
  }, {});

  return [...products]
    .filter((product) => product.active)
    .sort((first, second) => (quantityByProductId[second.id] ?? 0) - (quantityByProductId[first.id] ?? 0))[0];
};

const getStockRiskProduct = (products: Product[]) =>
  [...products]
    .filter((product) => product.active)
    .sort((first, second) => {
      const firstGap = (first.minStock ?? 5) - first.stock;
      const secondGap = (second.minStock ?? 5) - second.stock;

      return secondGap - firstGap;
    })[0];

export const buildOperationalDecisionSimulationReport = ({
  cashDifference = 0,
  fallbackMargin = 0.3,
  minMarginRate = 0.22,
  orders,
  products,
  purchases = [],
  transferSuggestions = [],
}: {
  cashDifference?: number;
  fallbackMargin?: number;
  minMarginRate?: number;
  orders: AdminOrder[];
  products: Product[];
  purchases?: PurchaseEntry[];
  transferSuggestions?: StoreTransferSuggestion[];
}): OperationalDecisionSimulationReport => {
  const scenarios: OperationalDecisionScenario[] = [];
  const topProduct = getTopProductBySales(products, orders);
  const stockRiskProduct = getStockRiskProduct(products);
  const averageTicket =
    orders.length > 0
      ? orders.reduce((total, order) => total + Math.max(0, order.total), 0) / orders.length
      : 0;

  if (topProduct) {
    const cost = getProductCost(topProduct, purchases, fallbackMargin);
    const nextPrice = roundMoney(topProduct.price * 0.9);
    const marginBefore = calculateMarginRate(topProduct.price, cost);
    const marginAfter = calculateMarginRate(nextPrice, cost);
    const minPrice = calculateMinimumPriceForMargin(cost, minMarginRate);
    const risk: OperationalDecisionRisk =
      nextPrice < minPrice || (marginAfter ?? 0) < minMarginRate
        ? 'red'
        : (marginAfter ?? 0) < minMarginRate + 0.08
          ? 'yellow'
          : 'green';

    scenarios.push({
      assumption: `${topProduct.name}: bajar precio 10% de ${roundMoney(topProduct.price)} a ${nextPrice}`,
      cashImpact: 0,
      id: `scenario-price-${topProduct.id}`,
      kind: 'price_change',
      marginAfter,
      marginBefore,
      recommendation: risk === 'red' ? 'No ejecutar sin subir precio sugerido o renegociar costo.' : 'Ejecutable con monitoreo de margen.',
      risk,
      stockImpact: 0,
      title: 'Bajar precio',
    });
  }

  if (averageTicket > 0) {
    const discountAmount = 5;
    const discountRate = discountAmount / averageTicket;
    const risk: OperationalDecisionRisk =
      discountRate >= fallbackMargin
        ? 'red'
        : discountRate >= Math.max(0, fallbackMargin - minMarginRate)
          ? 'yellow'
          : 'green';

    scenarios.push({
      assumption: `Cupon S/ ${discountAmount} sobre ticket promedio S/ ${roundMoney(averageTicket)}`,
      cashImpact: -roundMoney(discountAmount * Math.max(1, Math.min(10, orders.length))),
      id: 'scenario-promotion-discount',
      kind: 'promotion_discount',
      marginAfter: Math.max(0, fallbackMargin - discountRate),
      marginBefore: fallbackMargin,
      recommendation: risk === 'red' ? 'Reducir descuento o subir monto minimo.' : 'Probar con monto minimo y ventana corta.',
      risk,
      stockImpact: 0,
      title: 'Activar promocion',
    });
  }

  if (stockRiskProduct) {
    const cost = getProductCost(stockRiskProduct, purchases, fallbackMargin);
    const quantity = 50;
    const cashImpact = -roundMoney(quantity * cost);
    const stockAfter = stockRiskProduct.stock + quantity;
    const risk: OperationalDecisionRisk =
      stockRiskProduct.stock <= (stockRiskProduct.minStock ?? 5)
        ? 'green'
        : stockAfter > Math.max(20, (stockRiskProduct.minStock ?? 5) * 4)
          ? 'yellow'
          : 'green';

    scenarios.push({
      assumption: `${stockRiskProduct.name}: comprar ${quantity} und. a costo ${roundMoney(cost)}`,
      cashImpact,
      id: `scenario-purchase-${stockRiskProduct.id}`,
      kind: 'purchase_order',
      marginAfter: calculateMarginRate(stockRiskProduct.price, cost),
      marginBefore: calculateMarginRate(stockRiskProduct.price, cost),
      recommendation: risk === 'yellow' ? 'Ajustar cantidad para no sobrestockear.' : 'Compra recomendable si caja lo permite.',
      risk,
      stockImpact: quantity,
      title: 'Comprar 50 unidades',
    });
  }

  if (Math.abs(cashDifference) > 0) {
    scenarios.push({
      assumption: `Cerrar caja con diferencia de ${roundMoney(cashDifference)}`,
      cashImpact: roundMoney(cashDifference),
      id: 'scenario-cash-close',
      kind: 'cash_close_difference',
      marginAfter: null,
      marginBefore: null,
      recommendation: Math.abs(cashDifference) >= 20 ? 'Requiere motivo, auditoria y aprobacion.' : 'Cerrar con nota y seguimiento.',
      risk: Math.abs(cashDifference) >= 20 ? 'red' : 'yellow',
      stockImpact: 0,
      title: 'Cerrar caja con diferencia',
    });
  }

  const transfer = transferSuggestions[0];

  if (transfer) {
    scenarios.push({
      assumption: `${transfer.productName}: ${transfer.fromStoreId} -> ${transfer.toStoreId}, ${transfer.quantity} und.`,
      cashImpact: 0,
      id: `scenario-transfer-${transfer.id}`,
      kind: 'store_transfer',
      marginAfter: null,
      marginBefore: null,
      recommendation: transfer.urgency === 'critical' ? 'Priorizar transferencia hoy.' : 'Transferir antes del proximo pico.',
      risk: transfer.urgency === 'critical' ? 'yellow' : 'green',
      stockImpact: transfer.quantity,
      title: 'Transferir entre sucursales',
    });
  }

  return {
    scenarios,
    summary: {
      cashAtRisk: roundMoney(scenarios.reduce((total, scenario) => total + Math.min(0, scenario.cashImpact), 0)),
      marginRiskCount: scenarios.filter((scenario) => scenario.marginAfter !== null && scenario.marginAfter < minMarginRate).length,
      redRiskCount: scenarios.filter((scenario) => scenario.risk === 'red').length,
      scenarioCount: scenarios.length,
      stockUnitsMoved: scenarios.reduce((total, scenario) => total + Math.max(0, scenario.stockImpact), 0),
      yellowRiskCount: scenarios.filter((scenario) => scenario.risk === 'yellow').length,
    },
  };
};
