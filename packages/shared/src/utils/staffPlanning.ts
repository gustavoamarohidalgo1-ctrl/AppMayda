import type { AdminOrder } from '../services/adminOrderService';
import type { DemandForecastReport } from './demandForecast';

export type StaffPlanningRole = 'cashier' | 'courier' | 'preparer' | 'support';
export type StaffPlanningRisk = 'green' | 'red' | 'yellow';

export type StaffPlanningSlot = {
  cashierCount: number;
  courierCount: number;
  expectedOrders: number;
  id: string;
  preparerCount: number;
  rationale: string;
  risk: StaffPlanningRisk;
  supportCount: number;
  timeRange: string;
};

export type StaffPlanningReport = {
  generatedAt: string;
  slots: StaffPlanningSlot[];
  summary: {
    peakExpectedOrders: number;
    peakStaffCount: number;
    peakTimeRange?: string;
    totalCashierHours: number;
    totalCourierHours: number;
    totalPreparerHours: number;
    totalSupportHours: number;
    yellowOrRedSlots: number;
  };
};

const slotDefinitions = [
  { endHour: 12, id: 'morning', label: '08:00-12:00', startHour: 8 },
  { endHour: 16, id: 'midday', label: '12:00-16:00', startHour: 12 },
  { endHour: 20, id: 'afternoon', label: '16:00-20:00', startHour: 16 },
  { endHour: 23, id: 'night', label: '20:00-23:00', startHour: 20 },
];

const getOrderHour = (order: AdminOrder) => {
  const date = new Date(order.createdAt);

  return Number.isNaN(date.getTime()) ? 12 : date.getHours();
};

const getOrderSlotId = (order: AdminOrder) => {
  const hour = getOrderHour(order);

  return slotDefinitions.find((slot) => hour >= slot.startHour && hour < slot.endHour)?.id ?? 'midday';
};

const ceilStaff = (expectedOrders: number, capacity: number) =>
  Math.max(1, Math.ceil(Math.max(0, expectedOrders) / capacity));

export const buildStaffPlanningReport = ({
  demandForecastReport,
  forecastDays = 7,
  now = new Date(),
  orders,
}: {
  demandForecastReport: DemandForecastReport;
  forecastDays?: number;
  now?: Date;
  orders: AdminOrder[];
}): StaffPlanningReport => {
  const recentOrders = orders.filter((order) => order.status !== 'cancelled');
  const historicalSlotCounts = recentOrders.reduce<Record<string, number>>((counts, order) => {
    const slotId = getOrderSlotId(order);
    counts[slotId] = (counts[slotId] ?? 0) + 1;
    return counts;
  }, {});
  const totalHistoricalOrders = Math.max(1, Object.values(historicalSlotCounts).reduce((total, count) => total + count, 0));
  const forecastOrderDemand = Math.max(
    demandForecastReport.summary.peakDemand,
    Math.ceil(demandForecastReport.lines.reduce((total, line) => total + line.expectedDemand, 0) / Math.max(1, forecastDays)),
  );
  const baselineDailyOrders = Math.max(1, Math.ceil(recentOrders.length / Math.max(1, forecastDays)));
  const expectedDailyOrders = Math.max(baselineDailyOrders, forecastOrderDemand);
  const slots = slotDefinitions.map<StaffPlanningSlot>((slot) => {
    const historicalShare = (historicalSlotCounts[slot.id] ?? 0) / totalHistoricalOrders;
    const normalizedShare = historicalShare > 0 ? historicalShare : slot.id === 'midday' || slot.id === 'afternoon' ? 0.35 : 0.15;
    const expectedOrders = Math.max(1, Math.ceil(expectedDailyOrders * normalizedShare));
    const cashierCount = ceilStaff(expectedOrders, 16);
    const preparerCount = ceilStaff(expectedOrders, 10);
    const courierCount = slot.id === 'morning' ? Math.max(1, Math.ceil(expectedOrders / 14)) : ceilStaff(expectedOrders, 8);
    const supportCount = expectedOrders >= 18 ? 2 : 1;
    const risk: StaffPlanningRisk = expectedOrders >= 18 ? 'red' : expectedOrders >= 10 ? 'yellow' : 'green';

    return {
      cashierCount,
      courierCount,
      expectedOrders,
      id: slot.id,
      preparerCount,
      rationale: `${expectedOrders} pedidos esperados por historico, forecast, campanas y dia de semana.`,
      risk,
      supportCount,
      timeRange: slot.label,
    };
  });
  const peakSlot = [...slots].sort((first, second) =>
    second.expectedOrders - first.expectedOrders ||
    (second.cashierCount + second.preparerCount + second.courierCount + second.supportCount) -
      (first.cashierCount + first.preparerCount + first.courierCount + first.supportCount),
  )[0];

  return {
    generatedAt: now.toISOString(),
    slots,
    summary: {
      peakExpectedOrders: peakSlot?.expectedOrders ?? 0,
      peakStaffCount: peakSlot
        ? peakSlot.cashierCount + peakSlot.preparerCount + peakSlot.courierCount + peakSlot.supportCount
        : 0,
      peakTimeRange: peakSlot?.timeRange,
      totalCashierHours: slots.reduce((total, slot) => total + slot.cashierCount * 4, 0),
      totalCourierHours: slots.reduce((total, slot) => total + slot.courierCount * 4, 0),
      totalPreparerHours: slots.reduce((total, slot) => total + slot.preparerCount * 4, 0),
      totalSupportHours: slots.reduce((total, slot) => total + slot.supportCount * 4, 0),
      yellowOrRedSlots: slots.filter((slot) => slot.risk !== 'green').length,
    },
  };
};
