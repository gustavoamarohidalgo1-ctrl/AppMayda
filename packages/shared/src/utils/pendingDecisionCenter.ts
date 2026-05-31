import type { AdminTab } from './adminPermissions';
import type { InventoryBatchExpiryReport } from './inventoryBatchExpiry';
import type { LossShrinkageReport, LossShrinkageType } from './lossShrinkage';
import type { OwnerReplenishmentReport } from './ownerReplenishmentRules';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { PricingGuardReport, PromotionMarginGuardReport } from './pricingMargin';
import type { ReturnsRefundsReport } from './returnsRefunds';

export type PendingOwnerDecisionDomain =
  | 'batch'
  | 'discount'
  | 'loss'
  | 'payment'
  | 'price'
  | 'purchase'
  | 'return';
export type PendingOwnerDecisionRisk = 'green' | 'red' | 'yellow';
export type PendingOwnerDecisionStatus = 'blocked' | 'needs_owner' | 'review';

export type PendingOwnerDecisionLine = {
  actionLabel: string;
  detail: string;
  domain: PendingOwnerDecisionDomain;
  id: string;
  impactAmount: number;
  searchTerm?: string;
  status: PendingOwnerDecisionStatus;
  targetTab: AdminTab;
  title: string;
  tone: PendingOwnerDecisionRisk;
};

export type PendingDecisionCenterReport = {
  decisions: PendingOwnerDecisionLine[];
  generatedAt: string;
  summary: {
    approvalRequiredCount: number;
    blockedCount: number;
    decisionCount: number;
    highRiskCount: number;
    impactAmount: number;
    reviewCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const riskRank: Record<PendingOwnerDecisionRisk, number> = {
  red: 0,
  yellow: 1,
  green: 2,
};

const addDecision = (
  decisions: PendingOwnerDecisionLine[],
  decision: PendingOwnerDecisionLine,
) => {
  decisions.push({
    ...decision,
    impactAmount: roundMoney(Math.max(0, decision.impactAmount)),
  });
};

const getLossAction = (lossType: LossShrinkageType) => {
  if (lossType === 'breakage' || lossType === 'expiration') {
    return 'Registrar merma';
  }

  if (lossType === 'excessive_discount') {
    return 'Revisar descuento';
  }

  if (lossType === 'cash_difference' || lossType === 'internal_theft_risk') {
    return 'Aprobar ajuste';
  }

  if (lossType === 'refund_return') {
    return 'Validar devolucion';
  }

  return 'Resolver perdida';
};

export const buildPendingDecisionCenterReport = ({
  inventoryBatchExpiryReport,
  lossShrinkageReport,
  now = new Date(),
  ownerReplenishmentReport,
  paymentReconciliationReport,
  pricingGuardReport,
  promotionMarginGuardReport,
  returnsRefundsReport,
}: {
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  lossShrinkageReport: LossShrinkageReport;
  now?: Date;
  ownerReplenishmentReport: OwnerReplenishmentReport;
  paymentReconciliationReport: PaymentReconciliationReport;
  pricingGuardReport: PricingGuardReport;
  promotionMarginGuardReport: PromotionMarginGuardReport;
  returnsRefundsReport: ReturnsRefundsReport;
}): PendingDecisionCenterReport => {
  const decisions: PendingOwnerDecisionLine[] = [];

  ownerReplenishmentReport.decisions.slice(0, 12).forEach((decision) => {
    addDecision(decisions, {
      actionLabel: decision.status === 'blocked' ? 'Revisar regla' : 'Aprobar OC',
      detail: `${decision.productName}: comprar ${decision.suggestedQuantity} a ${decision.supplierName}. ${decision.recommendation}`,
      domain: 'purchase',
      id: `pending-purchase-${decision.productId}`,
      impactAmount: decision.cashCommitment,
      searchTerm: decision.productName,
      status: decision.status === 'blocked' ? 'blocked' : decision.status === 'review' ? 'review' : 'needs_owner',
      targetTab: 'purchases',
      title: 'Compra sugerida',
      tone: decision.status === 'blocked' ? 'red' : decision.status === 'review' ? 'yellow' : 'green',
    });
  });

  promotionMarginGuardReport.lines.slice(0, 8).forEach((line) => {
    addDecision(decisions, {
      actionLabel: line.status === 'blocked' ? 'Bloquear promo' : 'Ajustar promo',
      detail: `${line.label}: ${line.reason} Precio seguro minimo S/ ${line.minAllowedPrice.toFixed(2)}.`,
      domain: 'discount',
      id: `pending-promo-${line.type}-${line.id}`,
      impactAmount: line.maximumSafeDiscountAmount,
      searchTerm: line.label,
      status: line.status === 'blocked' ? 'blocked' : 'review',
      targetTab: 'promotions',
      title: 'Descuento o promo sensible',
      tone: line.status === 'blocked' ? 'red' : 'yellow',
    });
  });

  pricingGuardReport.lines
    .filter((line) => line.status !== 'healthy')
    .slice(0, 10)
    .forEach((line) => {
      addDecision(decisions, {
        actionLabel: line.status === 'blocked' ? 'Subir precio' : 'Revisar precio',
        detail: `${line.productName}: ${line.reasons[0] ?? 'Margen necesita revision.'}`,
        domain: 'price',
        id: `pending-price-${line.productId}`,
        impactAmount: line.suggestedPrice > line.unitPrice ? line.suggestedPrice - line.unitPrice : 0,
        searchTerm: line.productName,
        status: line.status === 'blocked' ? 'blocked' : 'review',
        targetTab: 'products',
        title: 'Cambio de precio pendiente',
        tone: line.status === 'blocked' ? 'red' : 'yellow',
      });
    });

  returnsRefundsReport.lines
    .filter((line) => line.approvalRequired)
    .slice(0, 10)
    .forEach((line) => {
      addDecision(decisions, {
        actionLabel: 'Aprobar devolucion',
        detail: `${line.orderId}: ${line.reasonLabel}. ${line.nextAction}`,
        domain: 'return',
        id: `pending-return-${line.claimId}`,
        impactAmount: line.refundAmount,
        searchTerm: line.orderId,
        status: 'needs_owner',
        targetTab: 'orders',
        title: 'Devolucion o compensacion',
        tone: line.risk === 'high' ? 'red' : 'yellow',
      });
    });

  inventoryBatchExpiryReport.batches
    .filter((batch) => batch.status === 'blocked' || batch.status === 'sell_first')
    .slice(0, 10)
    .forEach((batch) => {
      addDecision(decisions, {
        actionLabel: batch.status === 'blocked' ? 'Bloquear venta' : 'Promocion rapida',
        detail: `${batch.productName} lote ${batch.batchCode}: ${batch.recommendation}`,
        domain: 'batch',
        id: `pending-batch-${batch.id}`,
        impactAmount: batch.cashTied,
        searchTerm: batch.productName,
        status: batch.status === 'blocked' ? 'blocked' : 'review',
        targetTab: 'products',
        title: 'Lote o vencimiento',
        tone: batch.status === 'blocked' ? 'red' : 'yellow',
      });
    });

  lossShrinkageReport.lines.slice(0, 10).forEach((line) => {
    addDecision(decisions, {
      actionLabel: getLossAction(line.lossType),
      detail: `${line.title}: ${line.rootCause}. ${line.action}`,
      domain: 'loss',
      id: `pending-loss-${line.id}`,
      impactAmount: line.amount,
      searchTerm: line.title,
      status: line.lossType === 'internal_theft_risk' || line.lossType === 'cash_difference' ? 'needs_owner' : 'review',
      targetTab: line.lossType === 'stockout' || line.lossType === 'expiration' ? 'products' : 'dashboard',
      title: 'Merma o perdida',
      tone: line.lossType === 'internal_theft_risk' || line.amount >= 50 ? 'red' : 'yellow',
    });
  });

  paymentReconciliationReport.issues.slice(0, 10).forEach((issue) => {
    addDecision(decisions, {
      actionLabel: 'Resolver pago',
      detail: `${issue.orderId}: ${issue.detail}`,
      domain: 'payment',
      id: `pending-payment-${issue.id}`,
      impactAmount: 0,
      searchTerm: issue.orderId,
      status: issue.severity === 'high' ? 'needs_owner' : 'review',
      targetTab: 'orders',
      title: issue.title,
      tone: issue.severity === 'high' ? 'red' : 'yellow',
    });
  });

  const sortedDecisions = decisions
    .sort((first, second) =>
      riskRank[first.tone] - riskRank[second.tone] ||
      second.impactAmount - first.impactAmount ||
      first.title.localeCompare(second.title),
    )
    .slice(0, 80);

  return {
    decisions: sortedDecisions,
    generatedAt: now.toISOString(),
    summary: {
      approvalRequiredCount: sortedDecisions.filter((decision) => decision.status === 'needs_owner').length,
      blockedCount: sortedDecisions.filter((decision) => decision.status === 'blocked').length,
      decisionCount: sortedDecisions.length,
      highRiskCount: sortedDecisions.filter((decision) => decision.tone === 'red').length,
      impactAmount: roundMoney(sortedDecisions.reduce((total, decision) => total + decision.impactAmount, 0)),
      reviewCount: sortedDecisions.filter((decision) => decision.status === 'review').length,
    },
  };
};
