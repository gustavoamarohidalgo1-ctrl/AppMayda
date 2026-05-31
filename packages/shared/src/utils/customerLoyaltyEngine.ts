import type { CustomerCrmInsight, CustomerCrmTag } from './customerCrm';

export type CustomerLoyaltyActionType =
  | 'birthday'
  | 'coupon'
  | 'recovery'
  | 'referral'
  | 'reorder'
  | 'vip';

export type CustomerLoyaltyAction = {
  actionType: CustomerLoyaltyActionType;
  couponCode?: string;
  detail: string;
  lastContactedAt?: string;
  name: string;
  phone: string;
  priority: number;
  segment: CustomerCrmTag;
  suggestedProducts: string[];
  title: string;
};

export type CustomerLoyaltySegmentSummary = {
  actionCount: number;
  averageSpent: number;
  customerCount: number;
  label: string;
  segment: CustomerCrmTag;
  totalSpent: number;
};

export type CustomerLoyaltyActionReport = {
  actions: CustomerLoyaltyAction[];
  segments: CustomerLoyaltySegmentSummary[];
  summary: {
    birthdayActions: number;
    couponActions: number;
    highValueAtRisk: number;
    reorderActions: number;
    totalActions: number;
  };
};

const segmentLabels: Record<CustomerCrmTag, string> = {
  alto_valor: 'Alto valor',
  frecuente: 'Frecuentes',
  inactivo: 'Inactivos',
  nuevo: 'Nuevos',
};

const createAction = (
  customer: CustomerCrmInsight,
  action: Omit<CustomerLoyaltyAction, 'lastContactedAt' | 'name' | 'phone' | 'segment' | 'suggestedProducts'>,
): CustomerLoyaltyAction => ({
  ...action,
  lastContactedAt: customer.lastContactedAt,
  name: customer.name,
  phone: customer.phone,
  segment: customer.segment,
  suggestedProducts: customer.favoriteProducts.map((product) => product.name).slice(0, 3),
});

const getCustomerActions = (customer: CustomerCrmInsight): CustomerLoyaltyAction[] => {
  const actions: CustomerLoyaltyAction[] = [];

  if (customer.loyalty.birthdayPromotion?.active) {
    actions.push(createAction(customer, {
      actionType: 'birthday',
      couponCode: customer.loyalty.birthdayPromotion.code,
      detail: `${customer.loyalty.birthdayPromotion.label} · S/ ${customer.loyalty.birthdayPromotion.discountAmount.toFixed(2)} de beneficio`,
      priority: 100,
      title: 'Cumpleanos activo',
    }));
  }

  if (customer.daysSinceLastOrder >= 21) {
    actions.push(createAction(customer, {
      actionType: 'recovery',
      couponCode: customer.loyalty.automaticCoupon?.code,
      detail: `Sin compra hace ${customer.daysSinceLastOrder} dias · ultimo contacto ${customer.daysSinceLastContact ?? 'sin registro'}`,
      priority: 90 + Math.min(customer.daysSinceLastOrder, 30),
      title: 'Recuperar cliente',
    }));
  }

  if (customer.loyalty.automaticCoupon) {
    actions.push(createAction(customer, {
      actionType: 'coupon',
      couponCode: customer.loyalty.automaticCoupon.code,
      detail: customer.loyalty.automaticCoupon.reason,
      priority: 75,
      title: 'Cupon personalizado',
    }));
  }

  if (customer.segment === 'alto_valor' && customer.daysSinceLastOrder >= 14) {
    actions.push(createAction(customer, {
      actionType: 'vip',
      couponCode: customer.loyalty.automaticCoupon?.code,
      detail: `Cliente ${customer.loyalty.level} · gasto acumulado S/ ${customer.totalSpent.toFixed(2)}`,
      priority: 85,
      title: 'Cuidar alto valor',
    }));
  }

  if (customer.orderCount >= 2 && customer.favoriteProducts.length > 0) {
    actions.push(createAction(customer, {
      actionType: 'reorder',
      detail: `Recompra sugerida: ${customer.favoriteProducts.map((product) => product.name).slice(0, 2).join(', ')}`,
      priority: customer.segment === 'frecuente' ? 70 : 55,
      title: 'Recompra sugerida',
    }));
  }

  if (customer.orderCount >= 2 || customer.tags.includes('frecuente') || customer.tags.includes('alto_valor')) {
    actions.push(createAction(customer, {
      actionType: 'referral',
      detail: `Codigo ${customer.loyalty.referralCode}`,
      priority: 45,
      title: 'Referido disponible',
    }));
  }

  return actions;
};

export const buildCustomerLoyaltyActionReport = (
  customers: CustomerCrmInsight[],
): CustomerLoyaltyActionReport => {
  const actions = customers
    .flatMap(getCustomerActions)
    .sort((first, second) => second.priority - first.priority || first.name.localeCompare(second.name));
  const segments = (['inactivo', 'alto_valor', 'frecuente', 'nuevo'] as CustomerCrmTag[]).map((segment) => {
    const segmentCustomers = customers.filter((customer) => customer.segment === segment || customer.tags.includes(segment));
    const totalSpent = segmentCustomers.reduce((total, customer) => total + customer.totalSpent, 0);

    return {
      actionCount: actions.filter((action) => action.segment === segment).length,
      averageSpent: segmentCustomers.length > 0 ? totalSpent / segmentCustomers.length : 0,
      customerCount: segmentCustomers.length,
      label: segmentLabels[segment],
      segment,
      totalSpent,
    };
  });

  return {
    actions,
    segments,
    summary: {
      birthdayActions: actions.filter((action) => action.actionType === 'birthday').length,
      couponActions: actions.filter((action) => Boolean(action.couponCode)).length,
      highValueAtRisk: actions.filter((action) => action.actionType === 'vip').length,
      reorderActions: actions.filter((action) => action.actionType === 'reorder').length,
      totalActions: actions.length,
    },
  };
};
