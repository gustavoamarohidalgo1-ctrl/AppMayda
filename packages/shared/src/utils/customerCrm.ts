import type { CustomerProfile } from '../services/customerProfileService';
import type { AdminListOrder } from './adminPerformance';

export const CUSTOMER_CRM_REMINDER_DAYS = 21;
export const CUSTOMER_CRM_INACTIVE_DAYS = 30;
export const CUSTOMER_CRM_CONTACT_COOLDOWN_DAYS = 7;
export const CUSTOMER_CRM_FREQUENT_ORDER_MIN = 3;
export const CUSTOMER_CRM_HIGH_VALUE_MIN_TOTAL = 300;
export const CUSTOMER_LOYALTY_POINTS_PER_SOL = 1;
export const CUSTOMER_LOYALTY_REWARD_SPEND_STEP = 300;
export const CUSTOMER_LOYALTY_BIRTHDAY_WINDOW_DAYS = 14;

export type CustomerCrmTag = 'alto_valor' | 'frecuente' | 'inactivo' | 'nuevo';

export type CustomerWhatsAppTemplates = Record<CustomerCrmTag, string>;

export type WeeklyMarketingCampaign = {
  active: boolean;
  dayOfWeek: number;
  id: string;
  segment: CustomerCrmTag;
  title: string;
};

export type InactiveCustomerPromotion = {
  active: boolean;
  minDaysInactive: number;
};

export type CustomerLoyaltyLevel = 'bronce' | 'nuevo' | 'oro' | 'plata';

export type CustomerLoyaltyCoupon = {
  code: string;
  discountAmount: number;
  minAmount: number;
  reason: string;
};

export type CustomerBirthdayPromotion = {
  active: boolean;
  code: string;
  daysUntilBirthday: number;
  discountAmount: number;
  label: string;
  minAmount: number;
};

export type CustomerLoyaltyProfile = {
  automaticCoupon?: CustomerLoyaltyCoupon;
  benefits: string[];
  birthdayPromotion?: CustomerBirthdayPromotion;
  level: CustomerLoyaltyLevel;
  nextRewardAmount: number;
  points: number;
  referralCode: string;
};

export type CustomerCrmInsight<Order extends AdminListOrder = AdminListOrder> = {
  address: string;
  averageDaysBetweenOrders: number | null;
  birthDate?: string;
  campaignEligible: boolean;
  campaignReason: string;
  daysSinceLastContact: number | null;
  daysSinceLastOrder: number;
  favoriteProducts: Array<{ name: string; quantity: number }>;
  firstOrderAt: string;
  frequencyLabel: string;
  lastContactedAt?: string;
  lastOrderAt: string;
  loyalty: CustomerLoyaltyProfile;
  name: string;
  note?: string;
  orderCount: number;
  orders: Order[];
  phone: string;
  reminderLabel: string;
  segment: CustomerCrmTag;
  tags: CustomerCrmTag[];
  totalSpent: number;
};

export type CustomerCrmStats = {
  activeBirthdayPromotions: number;
  campaignCandidates: number;
  frequentCustomers: number;
  highValueCustomers: number;
  inactiveCustomers: number;
  loyaltyCoupons: number;
  loyaltyPoints: number;
  needsFollowUp: number;
  newCustomers: number;
  referralCandidates: number;
  totalCustomers: number;
};

export type CustomerMarketingSummary = {
  campaignEligibleCount: number;
  contactedCount: number;
  customerCount: number;
  label: string;
  recoveredCount: number;
  recoveryRate: number;
  segment: CustomerCrmTag;
  template: string;
};

export type WeeklyMarketingCalendarItem = {
  active: boolean;
  dayLabel: string;
  dayOfWeek: number;
  id: string;
  segment: CustomerCrmTag;
  targetCount: number;
  title: string;
};

type CampaignCoupon = {
  active: boolean;
  code: string;
  discountAmount: number;
  minAmount: number;
};

type CustomerMarketingSettings = {
  coupon?: CampaignCoupon;
  inactiveCustomerPromotion?: InactiveCustomerPromotion;
  weeklyCampaigns?: WeeklyMarketingCampaign[];
  whatsappTemplates?: Partial<CustomerWhatsAppTemplates>;
};

export const defaultCustomerWhatsAppTemplates: CustomerWhatsAppTemplates = {
  alto_valor: 'Hola {nombre}, soy de {negocio}. Gracias por confiar tanto en nosotros. Hoy tenemos una seleccion especial para ti{cuponTexto}.',
  frecuente: 'Hola {nombre}, soy de {negocio}. Ya tenemos novedades para tu proximo pedido, incluyendo {producto}{cuponTexto}.',
  inactivo: 'Hola {nombre}, soy de {negocio}. Hace unos dias no compras con nosotros y queremos ayudarte con tu siguiente pedido{cuponTexto}.',
  nuevo: 'Hola {nombre}, soy de {negocio}. Gracias por tu primera compra. Si necesitas reponer algo, te atendemos por aqui{cuponTexto}.',
};

export const defaultWeeklyMarketingCampaigns: WeeklyMarketingCampaign[] = [
  { active: true, dayOfWeek: 1, id: 'weekly-inactivos', segment: 'inactivo', title: 'Recuperar inactivos' },
  { active: true, dayOfWeek: 3, id: 'weekly-frecuentes', segment: 'frecuente', title: 'Recompra frecuentes' },
  { active: true, dayOfWeek: 5, id: 'weekly-alto-valor', segment: 'alto_valor', title: 'Clientes alto valor' },
  { active: false, dayOfWeek: 6, id: 'weekly-nuevos', segment: 'nuevo', title: 'Bienvenida nuevos' },
];

export const defaultInactiveCustomerPromotion: InactiveCustomerPromotion = {
  active: true,
  minDaysInactive: CUSTOMER_CRM_REMINDER_DAYS,
};

export const normalizeCustomerCrmText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const normalizeCrmPhone = (phone: string) => phone.replace(/\D/g, '');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const getTimestamp = (value: string) => {
  const timestamp = Date.parse(value);

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const getDaysBetween = (from: string | undefined, to: Date) => {
  const timestamp = getTimestamp(from ?? '');

  if (timestamp <= 0) {
    return null;
  }

  return Math.max(0, Math.floor((to.getTime() - timestamp) / MS_PER_DAY));
};

const getDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const getDaysUntilBirthday = (birthDate: string | undefined, now: Date) => {
  const parts = birthDate?.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!parts) {
    return null;
  }

  const month = Number(parts[2]);
  const day = Number(parts[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const today = new Date(`${getDateKey(now)}T00:00:00`);
  let nextBirthday = new Date(today.getFullYear(), month - 1, day);

  if (nextBirthday.getTime() < today.getTime()) {
    nextBirthday = new Date(today.getFullYear() + 1, month - 1, day);
  }

  return Math.max(0, Math.round((nextBirthday.getTime() - today.getTime()) / MS_PER_DAY));
};

const formatFrequencyLabel = (orderCount: number, averageDaysBetweenOrders: number | null) => {
  if (orderCount <= 1 || averageDaysBetweenOrders === null) {
    return 'Primera compra';
  }

  if (averageDaysBetweenOrders <= 7) {
    return 'Compra semanal';
  }

  if (averageDaysBetweenOrders <= 15) {
    return 'Cada 2 semanas';
  }

  if (averageDaysBetweenOrders <= 31) {
    return 'Compra mensual';
  }

  return `Cada ${averageDaysBetweenOrders} dias`;
};

const getPrimarySegment = ({
  daysSinceLastOrder,
  orderCount,
  tags,
}: {
  daysSinceLastOrder: number;
  orderCount: number;
  tags: CustomerCrmTag[];
}): CustomerCrmTag => {
  if (daysSinceLastOrder > CUSTOMER_CRM_INACTIVE_DAYS) {
    return 'inactivo';
  }

  if (tags.includes('alto_valor')) {
    return 'alto_valor';
  }

  if (orderCount >= CUSTOMER_CRM_FREQUENT_ORDER_MIN) {
    return 'frecuente';
  }

  return 'nuevo';
};

const getLoyaltyLevel = ({
  orderCount,
  totalSpent,
}: {
  orderCount: number;
  totalSpent: number;
}): CustomerLoyaltyLevel => {
  if (totalSpent >= CUSTOMER_CRM_HIGH_VALUE_MIN_TOTAL * 2) {
    return 'oro';
  }

  if (orderCount >= CUSTOMER_CRM_FREQUENT_ORDER_MIN || totalSpent >= CUSTOMER_CRM_HIGH_VALUE_MIN_TOTAL) {
    return 'plata';
  }

  if (orderCount >= 2) {
    return 'bronce';
  }

  return 'nuevo';
};

const getLoyaltyLevelLabel = (level: CustomerLoyaltyLevel) => {
  if (level === 'oro') {
    return 'Oro';
  }

  if (level === 'plata') {
    return 'Plata';
  }

  if (level === 'bronce') {
    return 'Bronce';
  }

  return 'Nuevo';
};

const createReferralCode = (phone: string) => `REF${phone.slice(-4) || 'MAYDA'}`;

const buildCustomerLoyaltyProfile = ({
  birthDate,
  daysSinceLastOrder,
  now,
  orderCount,
  phone,
  totalSpent,
}: {
  birthDate?: string;
  daysSinceLastOrder: number;
  now: Date;
  orderCount: number;
  phone: string;
  totalSpent: number;
}): CustomerLoyaltyProfile => {
  const points = Math.floor(totalSpent * CUSTOMER_LOYALTY_POINTS_PER_SOL);
  const rewardTier = Math.floor(totalSpent / CUSTOMER_LOYALTY_REWARD_SPEND_STEP);
  const nextRewardAmount = Math.max(0, CUSTOMER_LOYALTY_REWARD_SPEND_STEP * (rewardTier + 1) - totalSpent);
  const level = getLoyaltyLevel({ orderCount, totalSpent });
  const benefits = [
    orderCount >= CUSTOMER_CRM_FREQUENT_ORDER_MIN ? 'Atencion preferente en recompra' : '',
    totalSpent >= CUSTOMER_CRM_HIGH_VALUE_MIN_TOTAL ? 'Cupon por gasto acumulado' : '',
    daysSinceLastOrder >= CUSTOMER_CRM_REMINDER_DAYS ? 'Promo de retorno disponible' : '',
  ].filter(Boolean);
  const automaticCoupon =
    rewardTier > 0
      ? {
          code: `FIEL${Math.min(30, 5 + rewardTier * 5)}`,
          discountAmount: Math.min(30, 5 + rewardTier * 5),
          minAmount: 60,
          reason: `Acumulo ${points} punto(s) de fidelizacion.`,
        }
      : undefined;
  const daysUntilBirthday = getDaysUntilBirthday(birthDate, now);
  const birthdayPromotion =
    daysUntilBirthday !== null && daysUntilBirthday <= CUSTOMER_LOYALTY_BIRTHDAY_WINDOW_DAYS
      ? {
          active: true,
          code: `CUMPLE${phone.slice(-4) || 'MAYDA'}`,
          daysUntilBirthday,
          discountAmount: 8,
          label: daysUntilBirthday === 0 ? 'Cumpleanos hoy' : `Cumple en ${daysUntilBirthday} dias`,
          minAmount: 50,
        }
      : undefined;

  return {
    automaticCoupon,
    benefits: birthdayPromotion ? [...benefits, 'Promo de cumpleanos'] : benefits,
    birthdayPromotion,
    level,
    nextRewardAmount,
    points,
    referralCode: createReferralCode(phone),
  };
};

export const getCustomerCrmTagLabel = (tag: CustomerCrmTag) => {
  if (tag === 'alto_valor') {
    return 'Alto valor';
  }

  if (tag === 'frecuente') {
    return 'Frecuente';
  }

  if (tag === 'inactivo') {
    return 'Inactivo';
  }

  return 'Nuevo';
};

export const getCustomerLoyaltyLevelLabel = getLoyaltyLevelLabel;

export const normalizeCustomerWhatsAppTemplates = (
  templates?: Partial<CustomerWhatsAppTemplates>,
): CustomerWhatsAppTemplates => ({
  ...defaultCustomerWhatsAppTemplates,
  ...templates,
});

export const normalizeWeeklyMarketingCampaigns = (campaigns?: WeeklyMarketingCampaign[]) =>
  (campaigns?.length ? campaigns : defaultWeeklyMarketingCampaigns).map((campaign) => ({
    ...campaign,
    dayOfWeek: Math.min(6, Math.max(0, Math.floor(campaign.dayOfWeek))),
    title: campaign.title.trim() || getCustomerCrmTagLabel(campaign.segment),
  }));

export const buildCustomerCrmInsights = <Order extends AdminListOrder>({
  now = new Date(),
  orders,
  profiles,
}: {
  now?: Date;
  orders: Order[];
  profiles: Record<string, CustomerProfile>;
}): CustomerCrmInsight<Order>[] => {
  const customers = new Map<string, Order[]>();

  orders
    .filter((order) => order.status !== 'cancelled')
    .forEach((order) => {
      const phone = normalizeCrmPhone(order.customerPhone) || order.customerPhone;
      const currentOrders = customers.get(phone) ?? [];

      customers.set(phone, [...currentOrders, order]);
    });

  return [...customers.entries()]
    .map(([phone, customerOrders]) => {
      const sortedOrders = [...customerOrders].sort((first, second) => getTimestamp(second.createdAt) - getTimestamp(first.createdAt));
      const firstOrder = sortedOrders[sortedOrders.length - 1];
      const lastOrder = sortedOrders[0];
      const profile = profiles[phone];
      const totalSpent = sortedOrders.reduce((total, order) => total + Math.max(0, order.total), 0);
      const firstOrderAt = firstOrder?.createdAt ?? lastOrder.createdAt;
      const lastOrderAt = lastOrder.createdAt;
      const daysSinceLastOrder = getDaysBetween(lastOrderAt, now) ?? 0;
      const daysSinceLastContact = getDaysBetween(profile?.lastContactedAt, now);
      const orderCount = sortedOrders.length;
      const averageDaysBetweenOrders =
        orderCount > 1
          ? Math.max(1, Math.round((getTimestamp(lastOrderAt) - getTimestamp(firstOrderAt)) / MS_PER_DAY / (orderCount - 1)))
          : null;
      const tags: CustomerCrmTag[] = [];

      if (orderCount >= CUSTOMER_CRM_FREQUENT_ORDER_MIN) {
        tags.push('frecuente');
      }

      if (totalSpent >= CUSTOMER_CRM_HIGH_VALUE_MIN_TOTAL) {
        tags.push('alto_valor');
      }

      if (daysSinceLastOrder > CUSTOMER_CRM_INACTIVE_DAYS) {
        tags.push('inactivo');
      }

      if (tags.length === 0) {
        tags.push('nuevo');
      }

      const uniqueTags = [...new Set(tags)];
      const segment = getPrimarySegment({ daysSinceLastOrder, orderCount, tags: uniqueTags });
      const favoriteProducts = [...sortedOrders
        .reduce<Map<string, { name: string; quantity: number }>>((productMap, order) => {
          order.items.forEach((item) => {
            const currentProduct = productMap.get(item.productId) ?? { name: item.productName, quantity: 0 };
            productMap.set(item.productId, {
              name: currentProduct.name,
              quantity: currentProduct.quantity + Math.max(0, item.quantity),
            });
          });

          return productMap;
        }, new Map())
        .values()]
        .sort((first, second) => second.quantity - first.quantity)
        .slice(0, 3);
      const isContactCooldownOver =
        daysSinceLastContact === null || daysSinceLastContact >= CUSTOMER_CRM_CONTACT_COOLDOWN_DAYS;
      const needsFollowUp = daysSinceLastOrder >= CUSTOMER_CRM_REMINDER_DAYS && isContactCooldownOver;
      const reminderLabel = needsFollowUp
        ? `Sin compra hace ${daysSinceLastOrder} dias`
        : daysSinceLastContact !== null && daysSinceLastContact < CUSTOMER_CRM_CONTACT_COOLDOWN_DAYS
          ? `Contactado hace ${daysSinceLastContact} dias`
          : 'Al dia';
      const campaignEligible = needsFollowUp || segment === 'alto_valor' || segment === 'frecuente';
      const campaignReason = needsFollowUp
        ? reminderLabel
        : segment === 'alto_valor'
          ? 'Cliente de alto valor'
          : segment === 'frecuente'
            ? 'Cliente frecuente'
            : 'Cliente nuevo';
      const loyalty = buildCustomerLoyaltyProfile({
        birthDate: profile?.birthDate,
        daysSinceLastOrder,
        now,
        orderCount,
        phone,
        totalSpent,
      });

      return {
        address: lastOrder.customerAddress,
        averageDaysBetweenOrders,
        birthDate: profile?.birthDate,
        campaignEligible,
        campaignReason,
        daysSinceLastContact,
        daysSinceLastOrder,
        favoriteProducts,
        firstOrderAt,
        frequencyLabel: formatFrequencyLabel(orderCount, averageDaysBetweenOrders),
        lastContactedAt: profile?.lastContactedAt,
        lastOrderAt,
        loyalty,
        name: profile?.displayName ?? lastOrder.customerName,
        note: profile?.note,
        orderCount,
        orders: sortedOrders,
        phone,
        reminderLabel,
        segment,
        tags: uniqueTags,
        totalSpent,
      };
    })
    .sort((first, second) => {
      if (first.campaignEligible !== second.campaignEligible) {
        return first.campaignEligible ? -1 : 1;
      }

      return second.totalSpent - first.totalSpent;
    });
};

export const buildCustomerCrmStats = (customers: CustomerCrmInsight[]): CustomerCrmStats => ({
  activeBirthdayPromotions: customers.filter((customer) => customer.loyalty.birthdayPromotion?.active).length,
  campaignCandidates: customers.filter((customer) => customer.campaignEligible).length,
  frequentCustomers: customers.filter((customer) => customer.tags.includes('frecuente')).length,
  highValueCustomers: customers.filter((customer) => customer.tags.includes('alto_valor')).length,
  inactiveCustomers: customers.filter((customer) => customer.tags.includes('inactivo')).length,
  loyaltyCoupons: customers.filter((customer) => Boolean(customer.loyalty.automaticCoupon)).length,
  loyaltyPoints: customers.reduce((total, customer) => total + customer.loyalty.points, 0),
  needsFollowUp: customers.filter((customer) => customer.daysSinceLastOrder >= CUSTOMER_CRM_REMINDER_DAYS).length,
  newCustomers: customers.filter((customer) => customer.tags.includes('nuevo')).length,
  referralCandidates: customers.filter(
    (customer) =>
      customer.orderCount >= 2 ||
      customer.tags.includes('frecuente') ||
      customer.tags.includes('alto_valor'),
  ).length,
  totalCustomers: customers.length,
});

const getCustomerSegmentCustomers = (customers: CustomerCrmInsight[], segment: CustomerCrmTag) =>
  customers.filter((customer) => customer.tags.includes(segment) || customer.segment === segment);

const getRecoveredCustomerCount = (customers: CustomerCrmInsight[]) =>
  customers.filter((customer) => {
    if (!customer.lastContactedAt) {
      return false;
    }

    return getTimestamp(customer.lastOrderAt) > getTimestamp(customer.lastContactedAt);
  }).length;

const getCampaignCouponText = (
  customer:
    | (Pick<CustomerCrmInsight, 'daysSinceLastOrder' | 'segment' | 'tags'> &
        Partial<Pick<CustomerCrmInsight, 'loyalty'>>)
    | undefined,
  settings?: CustomerMarketingSettings,
) => {
  const birthdayCoupon = customer?.loyalty?.birthdayPromotion;
  const loyaltyCoupon = customer?.loyalty?.automaticCoupon;
  const coupon = settings?.coupon;
  const inactivePromotion = settings?.inactiveCustomerPromotion ?? defaultInactiveCustomerPromotion;
  const isInactiveCustomer =
    Boolean(customer) &&
    (customer?.tags.includes('inactivo') ||
      customer?.segment === 'inactivo' ||
      (customer?.daysSinceLastOrder ?? 0) >= inactivePromotion.minDaysInactive);

  if (birthdayCoupon?.active) {
    return ` Usa el cupon ${birthdayCoupon.code.toUpperCase()} desde S/ ${birthdayCoupon.minAmount.toFixed(2)} y ahorra S/ ${birthdayCoupon.discountAmount.toFixed(2)}`;
  }

  if (loyaltyCoupon) {
    return ` Usa el cupon ${loyaltyCoupon.code.toUpperCase()} desde S/ ${loyaltyCoupon.minAmount.toFixed(2)} y ahorra S/ ${loyaltyCoupon.discountAmount.toFixed(2)}`;
  }

  if (!coupon?.active || !coupon.code.trim()) {
    return '';
  }

  if (!customer || (inactivePromotion.active && isInactiveCustomer) || customer.segment === 'frecuente' || customer.segment === 'alto_valor') {
    return ` Usa el cupon ${coupon.code.toUpperCase()} desde S/ ${coupon.minAmount.toFixed(2)} y ahorra S/ ${coupon.discountAmount.toFixed(2)}`;
  }

  return '';
};

const renderCustomerTemplate = ({
  businessName,
  couponText,
  customer,
  template,
}: {
  businessName: string;
  couponText: string;
  customer?: Pick<CustomerCrmInsight, 'favoriteProducts' | 'name'>;
  template: string;
}) => {
  const favoriteProduct = customer?.favoriteProducts[0]?.name ?? 'tus productos favoritos';

  return template
    .replace(/\{nombre\}/g, customer?.name ?? 'cliente')
    .replace(/\{negocio\}/g, businessName)
    .replace(/\{producto\}/g, favoriteProduct)
    .replace(/\{cuponTexto\}/g, couponText ? ` ${couponText}.` : '')
    .replace(/\s+/g, ' ')
    .trim();
};

export const buildCustomerCampaignMessage = ({
  businessName,
  customer,
  settings,
  template,
}: {
  businessName: string;
  customer?:
    | (Pick<CustomerCrmInsight, 'daysSinceLastOrder' | 'favoriteProducts' | 'name' | 'segment' | 'tags'> &
        Partial<Pick<CustomerCrmInsight, 'loyalty'>>)
    | undefined;
  settings?: CustomerMarketingSettings;
  template?: string;
}) => {
  const templates = normalizeCustomerWhatsAppTemplates(settings?.whatsappTemplates);
  const segment = customer?.segment ?? 'nuevo';
  const resolvedTemplate = template ?? templates[segment];
  const couponText = getCampaignCouponText(customer, settings);

  return renderCustomerTemplate({
    businessName,
    couponText,
    customer,
    template: resolvedTemplate,
  });
};

export const buildCustomerBirthdayMessage = ({
  businessName,
  customer,
}: {
  businessName: string;
  customer: Pick<CustomerCrmInsight, 'loyalty' | 'name'>;
}) => {
  const promotion = customer.loyalty.birthdayPromotion;

  if (!promotion?.active) {
    return `Hola ${customer.name}, soy de ${businessName}. Queremos enviarte beneficios especiales por tu cumpleanos.`;
  }

  return `Hola ${customer.name}, soy de ${businessName}. ${promotion.label}: usa el cupon ${promotion.code.toUpperCase()} desde S/ ${promotion.minAmount.toFixed(2)} y ahorra S/ ${promotion.discountAmount.toFixed(2)}.`;
};

export const buildCustomerReferralMessage = ({
  businessName,
  customer,
}: {
  businessName: string;
  customer: Pick<CustomerCrmInsight, 'loyalty' | 'name'>;
}) =>
  `Hola ${customer.name}, soy de ${businessName}. Comparte tu codigo ${customer.loyalty.referralCode} por WhatsApp con un referido; cuando compre, ambos pueden recibir un beneficio.`;

export const buildCustomerMarketingSummaries = ({
  customers,
  settings,
}: {
  customers: CustomerCrmInsight[];
  settings?: CustomerMarketingSettings;
}): CustomerMarketingSummary[] => {
  const templates = normalizeCustomerWhatsAppTemplates(settings?.whatsappTemplates);

  return (['nuevo', 'inactivo', 'frecuente', 'alto_valor'] as CustomerCrmTag[]).map((segment) => {
    const segmentCustomers = getCustomerSegmentCustomers(customers, segment);
    const contactedCount = segmentCustomers.filter((customer) => Boolean(customer.lastContactedAt)).length;
    const recoveredCount = getRecoveredCustomerCount(segmentCustomers);

    return {
      campaignEligibleCount: segmentCustomers.filter((customer) => customer.campaignEligible).length,
      contactedCount,
      customerCount: segmentCustomers.length,
      label: getCustomerCrmTagLabel(segment),
      recoveredCount,
      recoveryRate: contactedCount > 0 ? recoveredCount / contactedCount : 0,
      segment,
      template: templates[segment],
    };
  });
};

const weekDayLabels = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];

export const buildWeeklyMarketingCalendar = ({
  customers,
  settings,
}: {
  customers: CustomerCrmInsight[];
  settings?: CustomerMarketingSettings;
}): WeeklyMarketingCalendarItem[] =>
  normalizeWeeklyMarketingCampaigns(settings?.weeklyCampaigns)
    .map((campaign) => ({
      active: campaign.active,
      dayLabel: weekDayLabels[campaign.dayOfWeek] ?? 'Sin dia',
      dayOfWeek: campaign.dayOfWeek,
      id: campaign.id,
      segment: campaign.segment,
      targetCount: getCustomerSegmentCustomers(customers, campaign.segment).filter((customer) => customer.campaignEligible).length,
      title: campaign.title,
    }))
    .sort((first, second) => first.dayOfWeek - second.dayOfWeek);
