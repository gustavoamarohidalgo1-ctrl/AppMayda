import type { Product } from '../types/shop';
import type { AdvancedInventoryReport } from './advancedInventory';
import type { IntelligentPurchasingReport } from './intelligentPurchasing';
import type { PurchaseEntry } from './purchasePlanning';
import type { SupplierPayableReport } from './supplierAccountsPayable';
import type { Supplier360Report } from './supplier360';

export type OwnerReplenishmentRuleType =
  | 'cash_commitment_cap'
  | 'min_margin'
  | 'min_stock'
  | 'overprice_guard'
  | 'preferred_supplier';
export type OwnerReplenishmentDecisionStatus = 'approved' | 'blocked' | 'review';

export type OwnerReplenishmentRule = {
  active: boolean;
  id: string;
  label: string;
  preferredSupplierName?: string;
  threshold?: number;
  type: OwnerReplenishmentRuleType;
};

export type OwnerReplenishmentDecision = {
  appliedRules: string[];
  availableStock: number;
  blockedReasons: string[];
  cashCommitment: number;
  marginRate: number;
  minStockTarget: number;
  productId: string;
  productName: string;
  recommendation: string;
  status: OwnerReplenishmentDecisionStatus;
  suggestedQuantity: number;
  supplierName: string;
};

export type OwnerReplenishmentReport = {
  decisions: OwnerReplenishmentDecision[];
  generatedAt: string;
  rules: OwnerReplenishmentRule[];
  summary: {
    approvedCount: number;
    blockedCashCommitment: number;
    blockedCount: number;
    cashCommitment: number;
    preferredSupplierName?: string;
    reviewCount: number;
    ruleCount: number;
    suggestedQuantity: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const latestPurchasesByProduct = (purchases: PurchaseEntry[]) =>
  purchases.reduce<Map<string, PurchaseEntry[]>>((groups, entry) => {
    groups.set(entry.productId, [...(groups.get(entry.productId) ?? []), entry]);
    return groups;
  }, new Map<string, PurchaseEntry[]>());

const getLatestPurchaseCost = (entries: PurchaseEntry[] | undefined) =>
  [...(entries ?? [])].sort((first, second) => parseTime(second.receivedAt ?? second.createdAt) - parseTime(first.receivedAt ?? first.createdAt))[0];

const getOverpriceRate = (entry: PurchaseEntry | undefined) => {
  if (!entry || !entry.previousUnitCost || entry.previousUnitCost <= 0) {
    return 0;
  }

  return Math.max(0, (entry.unitCost - entry.previousUnitCost) / entry.previousUnitCost);
};

const getUnitCost = ({
  fallbackMargin,
  latestPurchase,
  product,
}: {
  fallbackMargin: number;
  latestPurchase?: PurchaseEntry;
  product: Product;
}) => {
  if (latestPurchase?.unitCost !== undefined && latestPurchase.unitCost >= 0) {
    return latestPurchase.unitCost;
  }

  if (product.cost !== undefined && product.cost >= 0) {
    return product.cost;
  }

  return Math.max(0, product.price * (1 - Math.max(0, Math.min(1, fallbackMargin))));
};

const getMarginRate = (product: Product, unitCost: number) => {
  if (product.price <= 0) {
    return 0;
  }

  return roundRate((product.price - unitCost) / product.price);
};

const buildDefaultRules = ({
  cashCommitmentCap,
  minMarginRate,
  minStockTarget,
  overpriceRate,
  preferredSupplierName,
}: {
  cashCommitmentCap: number;
  minMarginRate: number;
  minStockTarget: number;
  overpriceRate: number;
  preferredSupplierName?: string;
}): OwnerReplenishmentRule[] => [
  {
    active: true,
    id: 'owner-min-stock',
    label: `Mantener minimo ${minStockTarget} unidades`,
    threshold: minStockTarget,
    type: 'min_stock',
  },
  {
    active: true,
    id: 'owner-cash-cap',
    label: `No comprar si caja comprometida supera ${cashCommitmentCap}`,
    threshold: cashCommitmentCap,
    type: 'cash_commitment_cap',
  },
  {
    active: true,
    id: 'owner-min-margin',
    label: `Bloquear compra si margen baja de ${Math.round(minMarginRate * 100)}%`,
    threshold: minMarginRate,
    type: 'min_margin',
  },
  {
    active: true,
    id: 'owner-overprice',
    label: `Revisar sobreprecio mayor a ${Math.round(overpriceRate * 100)}%`,
    threshold: overpriceRate,
    type: 'overprice_guard',
  },
  {
    active: Boolean(preferredSupplierName),
    id: 'owner-preferred-supplier',
    label: preferredSupplierName ? `Preferir ${preferredSupplierName} salvo sobreprecio` : 'Proveedor preferido pendiente',
    preferredSupplierName,
    type: 'preferred_supplier',
  },
];

const getActiveRule = (rules: OwnerReplenishmentRule[], type: OwnerReplenishmentRuleType) =>
  rules.find((rule) => rule.type === type && rule.active);

const getSupplierRisk = (supplier360Report: Supplier360Report, supplierName: string) =>
  supplier360Report.suppliers.find((supplier) => supplier.supplierName === supplierName)?.risk ?? 'green';

const getDecisionRecommendation = (status: OwnerReplenishmentDecisionStatus, blockedReasons: string[]) => {
  if (status === 'blocked') {
    return `Compra bloqueada: ${blockedReasons[0] ?? 'regla del dueno incumplida'}`;
  }

  if (status === 'review') {
    return `Revisar antes de comprar: ${blockedReasons[0] ?? 'proveedor o sobreprecio observado'}`;
  }

  return 'Compra sugerida dentro de reglas del dueno.';
};

const compareDecisions = (first: OwnerReplenishmentDecision, second: OwnerReplenishmentDecision) => {
  const rank: Record<OwnerReplenishmentDecisionStatus, number> = { blocked: 0, review: 1, approved: 2 };

  return rank[first.status] - rank[second.status] ||
    second.cashCommitment - first.cashCommitment ||
    second.suggestedQuantity - first.suggestedQuantity ||
    first.productName.localeCompare(second.productName);
};

export const buildOwnerReplenishmentReport = ({
  advancedInventoryReport,
  cashCommitmentCap = 1000,
  fallbackMargin = 0.3,
  intelligentPurchasingReport,
  minMarginRate = 0.25,
  minStockTarget = 10,
  now = new Date(),
  overpriceRate = 0.2,
  ownerRules,
  products,
  purchases = [],
  supplier360Report,
  supplierPayableReport,
}: {
  advancedInventoryReport: AdvancedInventoryReport;
  cashCommitmentCap?: number;
  fallbackMargin?: number;
  intelligentPurchasingReport: IntelligentPurchasingReport;
  minMarginRate?: number;
  minStockTarget?: number;
  now?: Date;
  overpriceRate?: number;
  ownerRules?: OwnerReplenishmentRule[];
  products: Product[];
  purchases?: PurchaseEntry[];
  supplier360Report: Supplier360Report;
  supplierPayableReport: SupplierPayableReport;
}): OwnerReplenishmentReport => {
  const preferredSupplierName = supplier360Report.summary.topSupplierName;
  const rules = ownerRules ?? buildDefaultRules({
    cashCommitmentCap,
    minMarginRate,
    minStockTarget,
    overpriceRate,
    preferredSupplierName,
  });
  const minStockRule = getActiveRule(rules, 'min_stock');
  const cashRule = getActiveRule(rules, 'cash_commitment_cap');
  const marginRule = getActiveRule(rules, 'min_margin');
  const overpriceRule = getActiveRule(rules, 'overprice_guard');
  const preferredSupplierRule = getActiveRule(rules, 'preferred_supplier');
  const inventoryByProduct = new Map(advancedInventoryReport.lines.map((line) => [line.productId, line]));
  const intelligentByProduct = new Map(intelligentPurchasingReport.lines.map((line) => [line.productId, line]));
  const purchasesByProduct = latestPurchasesByProduct(purchases);
  const currentCommittedCash = supplierPayableReport.summary.committedCashFlowAmount;
  const decisions = products
    .filter((product) => product.active)
    .map<OwnerReplenishmentDecision | null>((product) => {
      const inventoryLine = inventoryByProduct.get(product.id);
      const intelligentLine = intelligentByProduct.get(product.id);
      const availableStock = inventoryLine?.availableStock ?? product.stock;
      const minTarget = Math.max(product.minStock ?? 0, minStockRule?.threshold ?? minStockTarget);
      const latestPurchase = getLatestPurchaseCost(purchasesByProduct.get(product.id));
      const unitCost = getUnitCost({ fallbackMargin, latestPurchase, product });
      const suggestedQuantity = Math.max(
        intelligentLine?.recommendedQuantity ?? 0,
        inventoryLine?.recommendedPurchaseQuantity ?? 0,
        Math.max(0, minTarget - availableStock),
      );

      if (suggestedQuantity <= 0) {
        return null;
      }

      const cashCommitment = roundMoney(suggestedQuantity * unitCost);
      const marginRate = intelligentLine?.marginRate ?? getMarginRate(product, unitCost);
      const preferredSupplier = preferredSupplierRule?.preferredSupplierName;
      const suggestedSupplierName = intelligentLine?.recommendedSupplierName ??
        inventoryLine?.recommendedSupplierName ??
        latestPurchase?.supplierName ??
        preferredSupplier ??
        'Proveedor por definir';
      const supplierName = preferredSupplier && suggestedSupplierName === 'Proveedor por definir'
        ? preferredSupplier
        : suggestedSupplierName;
      const blockedReasons: string[] = [];
      const reviewReasons: string[] = [];
      const appliedRules = rules.filter((rule) => rule.active).map((rule) => rule.label);
      const overprice = getOverpriceRate(latestPurchase);

      if (marginRule?.threshold !== undefined && marginRate < marginRule.threshold) {
        blockedReasons.push(`margen ${Math.round(marginRate * 100)}% bajo minimo ${Math.round(marginRule.threshold * 100)}%`);
      }

      if (cashRule?.threshold !== undefined && currentCommittedCash + cashCommitment > cashRule.threshold) {
        blockedReasons.push(`caja comprometida ${roundMoney(currentCommittedCash + cashCommitment)} supera ${cashRule.threshold}`);
      }

      if (overpriceRule?.threshold !== undefined && overprice > overpriceRule.threshold) {
        reviewReasons.push(`sobreprecio ${Math.round(overprice * 100)}% vs costo anterior`);
      }

      if (preferredSupplier && supplierName !== preferredSupplier) {
        const supplierRisk = getSupplierRisk(supplier360Report, supplierName);

        if (supplierRisk === 'red' || supplierRisk === 'yellow') {
          reviewReasons.push(`proveedor ${supplierName} no preferido y riesgo ${supplierRisk}`);
        } else {
          reviewReasons.push(`validar si ${preferredSupplier} puede cubrir antes de usar ${supplierName}`);
        }
      }

      const status: OwnerReplenishmentDecisionStatus =
        blockedReasons.length > 0 ? 'blocked' : reviewReasons.length > 0 ? 'review' : 'approved';
      const reasons = [...blockedReasons, ...reviewReasons];

      return {
        appliedRules,
        availableStock,
        blockedReasons: reasons,
        cashCommitment,
        marginRate: roundRate(marginRate),
        minStockTarget: minTarget,
        productId: product.id,
        productName: product.name,
        recommendation: getDecisionRecommendation(status, reasons),
        status,
        suggestedQuantity,
        supplierName,
      };
    })
    .filter((decision): decision is OwnerReplenishmentDecision => Boolean(decision))
    .sort(compareDecisions);

  return {
    decisions,
    generatedAt: now.toISOString(),
    rules,
    summary: {
      approvedCount: decisions.filter((decision) => decision.status === 'approved').length,
      blockedCashCommitment: roundMoney(decisions.filter((decision) => decision.status === 'blocked').reduce((total, decision) => total + decision.cashCommitment, 0)),
      blockedCount: decisions.filter((decision) => decision.status === 'blocked').length,
      cashCommitment: roundMoney(decisions.reduce((total, decision) => total + decision.cashCommitment, 0)),
      preferredSupplierName,
      reviewCount: decisions.filter((decision) => decision.status === 'review').length,
      ruleCount: rules.filter((rule) => rule.active).length,
      suggestedQuantity: decisions.reduce((total, decision) => total + decision.suggestedQuantity, 0),
    },
  };
};
