import type { CustomerProfitabilityLine, CustomerProfitabilityReport } from './customerProfitability';

export type CustomerProfitabilityAction =
  | 'monitor'
  | 'pause_discounts'
  | 'protect_margin'
  | 'recover'
  | 'retain';

export type CustomerProfitabilityControlLine = {
  action: CustomerProfitabilityAction;
  customerName: string;
  detail: string;
  futureValueEstimate: number;
  id: string;
  phone: string;
  realMargin: number;
  realMarginRate: number;
  risk: CustomerProfitabilityLine['risk'];
  segmentLabel: string;
};

export type CustomerProfitabilityControlPanel = {
  lines: CustomerProfitabilityControlLine[];
  summary: {
    monitorCount: number;
    pauseDiscountCount: number;
    protectMarginCount: number;
    recoverCount: number;
    retainCount: number;
    totalCustomerCount: number;
  };
};

const getAction = (customer: CustomerProfitabilityLine): CustomerProfitabilityAction => {
  if (customer.realMargin < 0 || customer.discountAmount > customer.revenue * 0.18) {
    return 'pause_discounts';
  }

  if (customer.realMarginRate < 0.16) {
    return 'protect_margin';
  }

  if (customer.segment === 'inactivo' && customer.futureValueEstimate > 0) {
    return 'recover';
  }

  if (customer.futureValueEstimate >= 120 && customer.risk === 'green') {
    return 'retain';
  }

  return 'monitor';
};

const getDetail = (customer: CustomerProfitabilityLine, action: CustomerProfitabilityAction) => {
  if (action === 'pause_discounts') {
    return `Descuentos S/ ${customer.discountAmount.toFixed(2)} y margen real S/ ${customer.realMargin.toFixed(2)}.`;
  }

  if (action === 'protect_margin') {
    return `Margen ${(customer.realMarginRate * 100).toFixed(1)}%; usar combos con costo controlado.`;
  }

  if (action === 'recover') {
    return `Cliente inactivo con valor futuro estimado S/ ${customer.futureValueEstimate.toFixed(2)}.`;
  }

  if (action === 'retain') {
    return `Buen margen y valor futuro S/ ${customer.futureValueEstimate.toFixed(2)}.`;
  }

  return customer.recommendation;
};

export const buildCustomerProfitabilityControlPanel = (
  report: CustomerProfitabilityReport,
): CustomerProfitabilityControlPanel => {
  const lines = report.customers.map<CustomerProfitabilityControlLine>((customer) => {
    const action = getAction(customer);

    return {
      action,
      customerName: customer.name,
      detail: getDetail(customer, action),
      futureValueEstimate: customer.futureValueEstimate,
      id: `customer-profitability-control-${customer.phone}`,
      phone: customer.phone,
      realMargin: customer.realMargin,
      realMarginRate: customer.realMarginRate,
      risk: customer.risk,
      segmentLabel: customer.segmentLabel,
    };
  });
  const countByAction = (action: CustomerProfitabilityAction) =>
    lines.filter((line) => line.action === action).length;

  return {
    lines,
    summary: {
      monitorCount: countByAction('monitor'),
      pauseDiscountCount: countByAction('pause_discounts'),
      protectMarginCount: countByAction('protect_margin'),
      recoverCount: countByAction('recover'),
      retainCount: countByAction('retain'),
      totalCustomerCount: lines.length,
    },
  };
};
