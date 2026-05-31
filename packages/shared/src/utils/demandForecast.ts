import type { AdminOrder } from '../services/adminOrderService';
import type { PromotionSettings } from '../services/promotionService';
import type { Product } from '../types/shop';

export type DemandWeatherSignal = 'calor' | 'lluvia' | 'normal';

export type DemandForecastRisk = 'critical' | 'healthy' | 'warning';

export type DemandForecastCalendarEvent = {
  dateKey: string;
  demandMultiplier: number;
  kind: 'campaign' | 'holiday' | 'manual_weather';
  label: string;
};

export type DemandForecastLine = {
  dateKey: string;
  dayOfWeek: number;
  dayLabel: string;
  expectedDemand: number;
  factors: string[];
  productId: string;
  productName: string;
  recommendedPurchaseQuantity: number;
  risk: DemandForecastRisk;
  stockAfterDemand: number;
};

export type DemandForecastReport = {
  generatedAt: string;
  lines: DemandForecastLine[];
  summary: {
    criticalStockoutCount: number;
    forecastDays: number;
    peakDateKey?: string;
    peakDemand: number;
    recommendedPurchaseQuantity: number;
    staffingHint: string;
    warningCount: number;
  };
};

const DAY_MS = 24 * 60 * 60 * 1000;
const dayLabels = ['Dom', 'Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab'];

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const getBusinessDate = (dateKey: string) => {
  const timestamp = Date.parse(`${dateKey}T12:00:00.000Z`);

  return Number.isNaN(timestamp) ? new Date() : new Date(timestamp);
};

const buildRecentDemandByProduct = (orders: AdminOrder[], now: Date, windowDays: number) => {
  const cutoff = now.getTime() - windowDays * DAY_MS;

  return orders.reduce<Record<string, number>>((totals, order) => {
    const orderTime = Date.parse(order.createdAt);

    if (order.status === 'cancelled' || Number.isNaN(orderTime) || orderTime < cutoff) {
      return totals;
    }

    order.items.forEach((item) => {
      totals[item.productId] = (totals[item.productId] ?? 0) + Math.max(0, item.quantity);
    });

    return totals;
  }, {});
};

const getFortnightMultiplier = (date: Date) => {
  const day = date.getDate();

  return day >= 14 && day <= 16 ? 1.12 : day >= 28 ? 1.1 : 1;
};

const getWeatherMultiplier = (weather: DemandWeatherSignal) => {
  if (weather === 'lluvia') {
    return 1.08;
  }

  if (weather === 'calor') {
    return 1.05;
  }

  return 1;
};

const isPromotionScheduleActiveOnDate = (schedule: PromotionSettings['offerSchedule'] | undefined, dateKey: string) => {
  if (!schedule?.active) {
    return false;
  }

  if (schedule.startDate && dateKey < schedule.startDate) {
    return false;
  }

  if (schedule.endDate && dateKey > schedule.endDate) {
    return false;
  }

  return true;
};

export const buildDemandForecastReport = ({
  calendarEvents = [],
  forecastDays = 7,
  now = new Date(),
  orders,
  products,
  promotions,
  recentWindowDays = 30,
  weather = 'normal',
}: {
  calendarEvents?: DemandForecastCalendarEvent[];
  forecastDays?: number;
  now?: Date;
  orders: AdminOrder[];
  products: Product[];
  promotions?: PromotionSettings | null;
  recentWindowDays?: number;
  weather?: DemandWeatherSignal;
}): DemandForecastReport => {
  const recentDemandByProduct = buildRecentDemandByProduct(orders, now, recentWindowDays);
  const eventsByDate = calendarEvents.reduce<Record<string, DemandForecastCalendarEvent[]>>((events, event) => {
    events[event.dateKey] = [...(events[event.dateKey] ?? []), event];
    return events;
  }, {});
  const activeProducts = products.filter((product) => product.active);
  const lines = Array.from({ length: forecastDays }).flatMap<DemandForecastLine>((_, dayOffset) => {
    const date = new Date(now.getTime() + dayOffset * DAY_MS);
    const dateKey = toDateKey(date);
    const dayOfWeek = date.getDay();
    const dateEvents = eventsByDate[dateKey] ?? [];
    const weeklyCampaignActive = promotions?.weeklyCampaigns.some(
      (campaign) => campaign.active && campaign.dayOfWeek === dayOfWeek,
    ) ?? false;
    const scheduleActive = isPromotionScheduleActiveOnDate(promotions?.offerSchedule, dateKey);
    const eventMultiplier = dateEvents.reduce((multiplier, event) => multiplier * event.demandMultiplier, 1);
    const fortnightMultiplier = getFortnightMultiplier(date);
    const weatherMultiplier = getWeatherMultiplier(weather);
    const campaignMultiplier = weeklyCampaignActive || scheduleActive ? 1.12 : 1;

    return activeProducts.map((product) => {
      const baselineDailyDemand = (recentDemandByProduct[product.id] ?? Math.max(0, product.soldCount ?? 0)) / recentWindowDays;
      const expectedDemand = Math.max(0, Math.ceil(
        baselineDailyDemand * eventMultiplier * fortnightMultiplier * weatherMultiplier * campaignMultiplier,
      ));
      const stockAfterDemand = Math.max(0, product.stock - expectedDemand);
      const recommendedPurchaseQuantity = Math.max(0, (product.minStock ?? 5) + expectedDemand * 2 - product.stock);
      const risk: DemandForecastRisk =
        stockAfterDemand <= 0 && expectedDemand > 0
          ? 'critical'
          : stockAfterDemand <= (product.minStock ?? 5)
            ? 'warning'
            : 'healthy';
      const factors = [
        fortnightMultiplier > 1 ? 'quincena/fin de mes' : '',
        weather !== 'normal' ? `clima ${weather}` : '',
        weeklyCampaignActive ? 'campana semanal' : '',
        scheduleActive ? 'campana activa' : '',
        ...dateEvents.map((event) => event.label),
      ].filter(Boolean);

      return {
        dateKey,
        dayOfWeek,
        dayLabel: dayLabels[dayOfWeek],
        expectedDemand,
        factors,
        productId: product.id,
        productName: product.name,
        recommendedPurchaseQuantity,
        risk,
        stockAfterDemand,
      };
    });
  }).sort((first, second) =>
    second.expectedDemand - first.expectedDemand ||
    first.dateKey.localeCompare(second.dateKey) ||
    first.productName.localeCompare(second.productName),
  );
  const peakLine = lines[0];
  const criticalStockoutCount = lines.filter((line) => line.risk === 'critical').length;
  const warningCount = lines.filter((line) => line.risk === 'warning').length;
  const peakDemand = peakLine?.expectedDemand ?? 0;
  const peakDate = peakLine ? getBusinessDate(peakLine.dateKey) : undefined;
  const staffingHint =
    peakDemand >= 12
      ? `Refuerzo fuerte ${peakLine?.dayLabel ?? ''}${peakDate ? ` ${peakDate.getDate()}` : ''}`
      : peakDemand >= 6
        ? `Refuerzo ligero ${peakLine?.dayLabel ?? ''}`
        : 'Dotacion normal';

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      criticalStockoutCount,
      forecastDays,
      peakDateKey: peakLine?.dateKey,
      peakDemand,
      recommendedPurchaseQuantity: lines.reduce((total, line) => total + line.recommendedPurchaseQuantity, 0),
      staffingHint,
      warningCount,
    },
  };
};
