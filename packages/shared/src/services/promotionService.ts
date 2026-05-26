import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import {
  defaultCustomerWhatsAppTemplates,
  defaultInactiveCustomerPromotion,
  defaultWeeklyMarketingCampaigns,
  normalizeCustomerWhatsAppTemplates,
  normalizeWeeklyMarketingCampaigns,
  type CustomerWhatsAppTemplates,
  type InactiveCustomerPromotion,
  type WeeklyMarketingCampaign,
} from '../utils/customerCrm';

const PROMOTION_STORAGE_KEY = '@appmayda/promotions';
const PROMOTION_ROW_ID = 'main';

export type PromoCoupon = {
  active: boolean;
  code: string;
  discountAmount: number;
  minAmount: number;
};

export type PromoSchedule = {
  active: boolean;
  endDate: string;
  label: string;
  startDate: string;
};

export type PromoCombo = {
  active: boolean;
  id: string;
  name: string;
  price: number;
  productIds: string[];
};

export type PromotionSettings = {
  bannerTitle: string;
  bannerText: string;
  coupon: PromoCoupon;
  inactiveCustomerPromotion: InactiveCustomerPromotion;
  offerSchedule: PromoSchedule;
  featuredProductIds: string[];
  offerProductIds: string[];
  combos: PromoCombo[];
  weeklyCampaigns: WeeklyMarketingCampaign[];
  whatsappTemplates: CustomerWhatsAppTemplates;
};

type SupabasePromotionSettings = {
  banner_text: string;
  banner_title: string;
  combos: PromoCombo[];
  coupon: PromoCoupon;
  featured_product_ids: string[];
  id: string;
  inactive_customer_promotion?: InactiveCustomerPromotion;
  offer_schedule: PromoSchedule;
  offer_product_ids: string[];
  weekly_campaigns?: WeeklyMarketingCampaign[];
  whatsapp_templates?: Partial<CustomerWhatsAppTemplates>;
};

export const defaultPromotionSettings: PromotionSettings = {
  bannerTitle: 'Ofertas listas para hoy',
  bannerText: 'Ahorra en productos esenciales y confirma tu pedido por WhatsApp.',
  coupon: {
    active: true,
    code: 'MAYDA5',
    discountAmount: 5,
    minAmount: 45,
  },
  offerSchedule: {
    active: true,
    endDate: '',
    label: 'Campana vigente',
    startDate: '',
  },
  featuredProductIds: ['p-001', 'p-007', 'p-008'],
  offerProductIds: ['p-001', 'p-003'],
  inactiveCustomerPromotion: defaultInactiveCustomerPromotion,
  weeklyCampaigns: defaultWeeklyMarketingCampaigns,
  whatsappTemplates: defaultCustomerWhatsAppTemplates,
  combos: [
    {
      active: true,
      id: 'combo-basico',
      name: 'Combo ahorro familiar',
      price: 26.9,
      productIds: ['p-001', 'p-002'],
    },
  ],
};

const normalizePromotionSettings = (settings?: Partial<PromotionSettings>): PromotionSettings => ({
  ...defaultPromotionSettings,
  ...settings,
  combos: settings?.combos ?? defaultPromotionSettings.combos,
  coupon: {
    ...defaultPromotionSettings.coupon,
    ...settings?.coupon,
  },
  featuredProductIds: settings?.featuredProductIds ?? defaultPromotionSettings.featuredProductIds,
  inactiveCustomerPromotion: {
    ...defaultPromotionSettings.inactiveCustomerPromotion,
    ...settings?.inactiveCustomerPromotion,
  },
  offerProductIds: settings?.offerProductIds ?? defaultPromotionSettings.offerProductIds,
  offerSchedule: {
    ...defaultPromotionSettings.offerSchedule,
    ...settings?.offerSchedule,
  },
  weeklyCampaigns: normalizeWeeklyMarketingCampaigns(settings?.weeklyCampaigns),
  whatsappTemplates: normalizeCustomerWhatsAppTemplates(settings?.whatsappTemplates),
});

const fromSupabasePromotions = (settings: SupabasePromotionSettings): PromotionSettings => ({
  ...normalizePromotionSettings({
    bannerText: settings.banner_text,
    bannerTitle: settings.banner_title,
    combos: settings.combos ?? [],
    coupon: settings.coupon ?? defaultPromotionSettings.coupon,
    featuredProductIds: settings.featured_product_ids ?? [],
    inactiveCustomerPromotion: settings.inactive_customer_promotion ?? defaultPromotionSettings.inactiveCustomerPromotion,
    offerProductIds: settings.offer_product_ids ?? [],
    offerSchedule: settings.offer_schedule ?? defaultPromotionSettings.offerSchedule,
    weeklyCampaigns: settings.weekly_campaigns ?? defaultPromotionSettings.weeklyCampaigns,
    whatsappTemplates: normalizeCustomerWhatsAppTemplates(settings.whatsapp_templates),
  }),
});

const toSupabasePromotions = (settings: PromotionSettings) => ({
  banner_text: settings.bannerText,
  banner_title: settings.bannerTitle,
  combos: settings.combos,
  coupon: settings.coupon,
  featured_product_ids: settings.featuredProductIds,
  id: PROMOTION_ROW_ID,
  inactive_customer_promotion: settings.inactiveCustomerPromotion,
  offer_schedule: settings.offerSchedule,
  offer_product_ids: settings.offerProductIds,
  weekly_campaigns: settings.weeklyCampaigns,
  whatsapp_templates: settings.whatsappTemplates,
});

const toDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

export const isPromoScheduleActive = (schedule: PromoSchedule, now = new Date()) => {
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

export const loadPromotions = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabasePromotionSettings[]>(
        `promotion_settings?select=*&id=eq.${PROMOTION_ROW_ID}&limit=1`,
      );

      if (rows[0]) {
        return fromSupabasePromotions(rows[0]);
      }
    } catch {
      // Local promotions keep both apps usable while Supabase policies are being configured.
    }
  }

  const storedPromotions = await readJsonStorage<Partial<PromotionSettings> | null>(PROMOTION_STORAGE_KEY, null);
  return storedPromotions ? normalizePromotionSettings(storedPromotions) : defaultPromotionSettings;
};

export const savePromotions = async (nextPromotions: PromotionSettings) => {
  await writeJsonStorage(PROMOTION_STORAGE_KEY, nextPromotions);

  if (!isSupabaseConfigured()) {
    return;
  }

  await supabaseFetch<SupabasePromotionSettings[]>('promotion_settings?on_conflict=id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: toSupabasePromotions(nextPromotions),
  }).catch(() => undefined);
};

export const createComboId = () => `combo-${Date.now()}`;
