import type { CustomerMarketingSummary } from './customerCrm';
import { formatCurrency } from './currency';
import { normalizeStoreId } from './multiStore';
import {
  calculateMarginRate,
  calculateMinimumPriceForMargin,
  DEFAULT_MIN_MARGIN_RATE,
  DEFAULT_REVIEW_MARGIN_BUFFER,
  evaluateComboMarginGuard,
  type PricingMarginStatus,
} from './pricingMargin';
import type { PromotionSettings } from '../services/promotionService';
import type { Product } from '../types/shop';

export type AdvancedPromotionKind =
  | 'combo_dynamic'
  | 'crm_segment'
  | 'hourly_schedule'
  | 'store_scope'
  | 'two_for_one'
  | 'volume_discount';

export type AdvancedPromotionSignal = {
  autoBlockReason?: string;
  detail: string;
  discountAmount: number;
  id: string;
  kind: AdvancedPromotionKind;
  label: string;
  marginRate: number | null;
  maxStockToCommit: number;
  minAllowedPrice: number;
  revenueFloor: number;
  stockAfterPromotion: number | null;
  status: PricingMarginStatus | 'active' | 'ready';
  storeId?: string;
  target?: string;
};

export type AdvancedPromotionReport = {
  blocksPromotionChanges: boolean;
  generatedAt: string;
  signals: AdvancedPromotionSignal[];
  summary: {
    activeRuleCount: number;
    autoBlockedCount: number;
    blockedCount: number;
    crmSegmentRuleCount: number;
    dynamicComboCount: number;
    hourlyRuleCount: number;
    readyCount: number;
    reviewCount: number;
    segmentCouponCount: number;
    stockLimitedCount: number;
    storeScopedRuleCount: number;
    twoForOneCandidateCount: number;
    volumeDiscountCandidateCount: number;
    weekdayRuleCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const toDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const isAdvancedPromoScheduleActive = (
  schedule: PromotionSettings['offerSchedule'],
  now: Date,
) => {
  if (!schedule.active) {
    return false;
  }

  const today = toDateKey(now);

  if (schedule.startDate && today < schedule.startDate) {
    return false;
  }

  if (schedule.endDate && today > schedule.endDate) {
    return false;
  }

  return true;
};

const getProductMargin = (
  product: Product,
  effectivePrice: number,
) => calculateMarginRate(effectivePrice, product.cost);

const getProductMinStock = (product: Pick<Product, 'minStock'>) => Math.max(1, product.minStock ?? 5);

const getMaxStockToCommit = (product: Product) => Math.max(0, Math.max(0, product.stock) - getProductMinStock(product));

const getPromotionStatus = (
  marginRate: number | null,
  effectivePrice: number,
  minAllowedPrice: number,
  minMarginRate: number,
  reviewMarginBuffer: number,
): PricingMarginStatus | 'ready' => {
  if (marginRate === null) {
    return 'review';
  }

  if (effectivePrice < minAllowedPrice || marginRate < minMarginRate) {
    return 'blocked';
  }

  if (marginRate < minMarginRate + reviewMarginBuffer) {
    return 'review';
  }

  return 'ready';
};

const buildTwoForOneSignals = (
  products: Product[],
  {
    minMarginRate,
    reviewMarginBuffer,
  }: {
    minMarginRate: number;
    reviewMarginBuffer: number;
  },
) =>
  products
    .filter((product) => product.active)
    .slice(0, 8)
    .map<AdvancedPromotionSignal>((product) => {
      const effectivePrice = product.price / 2;
      const minAllowedPrice = calculateMinimumPriceForMargin(product.cost, minMarginRate);
      const marginRate = getProductMargin(product, effectivePrice);
      const marginStatus = getPromotionStatus(marginRate, effectivePrice, minAllowedPrice, minMarginRate, reviewMarginBuffer);
      const maxStockToCommit = getMaxStockToCommit(product);
      const stockAfterPromotion = product.stock - 2;
      const stockStatus: PricingMarginStatus | 'ready' =
        product.stock < 2 || maxStockToCommit < 2
          ? 'blocked'
          : stockAfterPromotion <= getProductMinStock(product)
            ? 'review'
            : 'ready';
      const status: PricingMarginStatus | 'ready' =
        marginStatus === 'blocked' || stockStatus === 'blocked'
          ? 'blocked'
          : marginStatus === 'review' || stockStatus === 'review'
            ? 'review'
            : 'ready';
      const autoBlockReason =
        status === 'blocked'
          ? marginStatus === 'blocked'
            ? 'Bloqueado por margen minimo.'
            : 'Bloqueado por limite de stock.'
          : undefined;

      return {
        autoBlockReason,
        detail: `2x1 deja precio efectivo ${formatCurrency(effectivePrice)} por unidad. Limite stock ${maxStockToCommit} und.`,
        discountAmount: roundMoney(product.price),
        id: `two-for-one-${product.id}`,
        kind: 'two_for_one',
        label: `2x1 ${product.name}`,
        marginRate,
        maxStockToCommit,
        minAllowedPrice,
        revenueFloor: roundMoney(product.price * 2),
        stockAfterPromotion,
        status,
        storeId: normalizeStoreId(product.storeId),
        target: product.id,
      };
    });

const buildVolumeDiscountSignals = (
  products: Product[],
  {
    minMarginRate,
    reviewMarginBuffer,
  }: {
    minMarginRate: number;
    reviewMarginBuffer: number;
  },
) =>
  products
    .filter((product) => product.active && product.stock >= Math.max(3, (product.minStock ?? 5) * 2))
    .slice(0, 8)
    .map<AdvancedPromotionSignal>((product) => {
      const effectivePrice = product.price * 0.9;
      const minAllowedPrice = calculateMinimumPriceForMargin(product.cost, minMarginRate);
      const marginRate = getProductMargin(product, effectivePrice);
      const marginStatus = getPromotionStatus(marginRate, effectivePrice, minAllowedPrice, minMarginRate, reviewMarginBuffer);
      const maxStockToCommit = getMaxStockToCommit(product);
      const stockAfterPromotion = product.stock - 3;
      const status: PricingMarginStatus | 'ready' =
        maxStockToCommit < 3
          ? 'blocked'
          : stockAfterPromotion <= getProductMinStock(product)
            ? marginStatus === 'blocked' ? 'blocked' : 'review'
            : marginStatus;
      const autoBlockReason =
        status === 'blocked'
          ? marginStatus === 'blocked'
            ? 'Bloqueado por margen minimo.'
            : 'Bloqueado por limite de stock.'
          : undefined;

      return {
        autoBlockReason,
        detail: `10% por 3+ unidades. Stock disponible ${product.stock}, limite promo ${maxStockToCommit}.`,
        discountAmount: roundMoney(product.price * 0.1),
        id: `volume-${product.id}`,
        kind: 'volume_discount',
        label: `Volumen ${product.name}`,
        marginRate,
        maxStockToCommit,
        minAllowedPrice,
        revenueFloor: roundMoney(effectivePrice * 3),
        stockAfterPromotion,
        status,
        storeId: normalizeStoreId(product.storeId),
        target: product.id,
      };
    });

export const buildAdvancedPromotionReport = ({
  customerMarketingSummaries = [],
  minMarginRate = DEFAULT_MIN_MARGIN_RATE,
  now = new Date(),
  products,
  promotions,
  reviewMarginBuffer = DEFAULT_REVIEW_MARGIN_BUFFER,
}: {
  customerMarketingSummaries?: CustomerMarketingSummary[];
  minMarginRate?: number;
  now?: Date;
  products: Product[];
  promotions: PromotionSettings;
  reviewMarginBuffer?: number;
}): AdvancedPromotionReport => {
  const comboSignals = promotions.combos
    .map<AdvancedPromotionSignal>((combo) => {
      const guard = evaluateComboMarginGuard(combo, products, { minMarginRate, reviewMarginBuffer });
      const comboStockLimits = combo.productIds.map((productId) => {
        const product = products.find((item) => item.id === productId);

        return product ? getMaxStockToCommit(product) : 0;
      });
      const maxStockToCommit = comboStockLimits.length > 0 ? Math.min(...comboStockLimits) : 0;
      const status =
        guard.status === 'healthy'
          ? combo.active
            ? 'active'
            : maxStockToCommit <= 0
              ? 'blocked'
              : 'ready'
          : guard.status;

      return {
        autoBlockReason: status === 'blocked' && guard.status === 'healthy' ? 'Bloqueado por limite de stock.' : undefined,
        detail: `${guard.reason} Limite combo ${maxStockToCommit} venta(s).`,
        discountAmount: Math.max(0, guard.minAllowedPrice - guard.unitPrice),
        id: `combo-${guard.id}`,
        kind: 'combo_dynamic' as const,
        label: guard.label,
        marginRate: guard.marginRate,
        maxStockToCommit,
        minAllowedPrice: guard.minAllowedPrice,
        revenueFloor: guard.unitPrice,
        stockAfterPromotion: null,
        status,
        target: guard.id,
      };
    });
  const twoForOneSignals = buildTwoForOneSignals(products, { minMarginRate, reviewMarginBuffer });
  const volumeDiscountSignals = buildVolumeDiscountSignals(products, { minMarginRate, reviewMarginBuffer });
  const scheduleActive = isAdvancedPromoScheduleActive(promotions.offerSchedule, now);
  const scheduleSignal: AdvancedPromotionSignal = {
    detail: scheduleActive
      ? `${promotions.offerSchedule.label} esta dentro del rango configurado.`
      : `${promotions.offerSchedule.label || 'Campana'} no esta activa hoy.`,
    discountAmount: promotions.coupon.active ? promotions.coupon.discountAmount : 0,
    id: 'hourly-schedule',
    kind: 'hourly_schedule',
    label: 'Promos por horario/rango',
    marginRate: null,
    maxStockToCommit: 0,
    minAllowedPrice: 0,
    revenueFloor: promotions.coupon.minAmount,
    stockAfterPromotion: null,
    status: scheduleActive ? 'active' : 'review',
  };
  const productStoreIds = new Set(products.map((product) => normalizeStoreId(product.storeId)));
  const storeSignals = [...productStoreIds].map<AdvancedPromotionSignal>((storeId) => {
    const storeOfferCount = products.filter(
      (product) => normalizeStoreId(product.storeId) === storeId && promotions.offerProductIds.includes(product.id),
    ).length;

    return {
      detail: `${storeOfferCount} producto(s) en oferta para esta sucursal.`,
      discountAmount: 0,
      id: `store-${storeId}`,
      kind: 'store_scope',
      label: `Promos ${storeId}`,
      marginRate: null,
      maxStockToCommit: 0,
      minAllowedPrice: 0,
      revenueFloor: 0,
      stockAfterPromotion: null,
      status: storeOfferCount > 0 ? 'active' : 'ready',
      storeId,
    };
  });
  const crmSignals = customerMarketingSummaries.map<AdvancedPromotionSignal>((summary) => ({
    detail: `${summary.campaignEligibleCount} candidato(s), recuperacion ${Math.round(summary.recoveryRate * 100)}%. Cupon segmentado ${promotions.coupon.code || 'sin codigo'}.`,
    discountAmount: promotions.coupon.active ? promotions.coupon.discountAmount : 0,
    id: `crm-${summary.segment}`,
    kind: 'crm_segment',
    label: `Cupon segmento ${summary.label}`,
    marginRate: null,
    maxStockToCommit: 0,
    minAllowedPrice: promotions.coupon.minAmount,
    revenueFloor: promotions.coupon.minAmount,
    stockAfterPromotion: null,
    status: summary.campaignEligibleCount > 0 ? 'ready' : 'review',
    target: summary.segment,
  }));
  const todayDayOfWeek = now.getDay();
  const weekdaySignals = promotions.weeklyCampaigns
    .filter((campaign) => campaign.active)
    .map<AdvancedPromotionSignal>((campaign) => ({
      detail: `Dia ${campaign.dayOfWeek}, segmento ${campaign.segment}. ${campaign.dayOfWeek === todayDayOfWeek ? 'Activa hoy.' : 'Programada.'}`,
      discountAmount: promotions.coupon.active ? promotions.coupon.discountAmount : 0,
      id: `weekday-${campaign.id}`,
      kind: 'hourly_schedule',
      label: `Calendario ${campaign.title}`,
      marginRate: null,
      maxStockToCommit: 0,
      minAllowedPrice: promotions.coupon.minAmount,
      revenueFloor: promotions.coupon.minAmount,
      stockAfterPromotion: null,
      status: campaign.dayOfWeek === todayDayOfWeek ? 'active' : 'ready',
      target: campaign.segment,
    }));
  const signals = [
    ...comboSignals,
    ...twoForOneSignals,
    ...volumeDiscountSignals,
    scheduleSignal,
    ...weekdaySignals,
    ...storeSignals,
    ...crmSignals,
  ].sort((first, second) => {
    const statusRank: Record<string, number> = {
      blocked: 0,
      review: 1,
      ready: 2,
      active: 3,
      healthy: 4,
    };

    return (statusRank[first.status] ?? 5) - (statusRank[second.status] ?? 5);
  });

  return {
    blocksPromotionChanges: signals.some((signal) => signal.status === 'blocked'),
    generatedAt: now.toISOString(),
    signals,
    summary: {
      activeRuleCount: signals.filter((signal) => signal.status === 'active').length,
      autoBlockedCount: signals.filter((signal) => signal.autoBlockReason).length,
      blockedCount: signals.filter((signal) => signal.status === 'blocked').length,
      crmSegmentRuleCount: crmSignals.length,
      dynamicComboCount: comboSignals.length,
      hourlyRuleCount: 1 + weekdaySignals.length,
      readyCount: signals.filter((signal) => signal.status === 'ready').length,
      reviewCount: signals.filter((signal) => signal.status === 'review').length,
      segmentCouponCount: crmSignals.filter((signal) => signal.status === 'ready').length,
      stockLimitedCount: signals.filter((signal) => signal.maxStockToCommit > 0 && signal.maxStockToCommit <= 3).length,
      storeScopedRuleCount: storeSignals.length,
      twoForOneCandidateCount: twoForOneSignals.filter((signal) => signal.status === 'ready').length,
      volumeDiscountCandidateCount: volumeDiscountSignals.filter((signal) => signal.status === 'ready').length,
      weekdayRuleCount: weekdaySignals.length,
    },
  };
};
