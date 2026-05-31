import { Alert } from 'react-native';
import type { Dispatch, SetStateAction } from 'react';

import {
  type AuditEntityType,
  type AuditEvent,
  type Category,
  type Product,
  evaluateComboMarginGuard,
  evaluateProductPricing,
  formatCurrency,
} from '@appmayda/shared/admin';
import {
  createCategoryId,
  createComboId,
  saveCategories,
  savePromotions,
  type PromoCombo,
  type PromotionSettings,
} from '@appmayda/shared/catalog';
import type { CustomerCrmTag } from '@appmayda/shared/admin';

import type { CategoryDraft, ComboDraft } from '../types/admin';

type RecordAdminAudit = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

type UseAdminPromotionsControllerParams = {
  adminCategories: Category[];
  categoryDraft: CategoryDraft;
  comboDraft: ComboDraft;
  onRecordAudit: RecordAdminAudit;
  products: Product[];
  promotions: PromotionSettings | null;
  setAdminCategories: Dispatch<SetStateAction<Category[]>>;
  setCategoryDraft: Dispatch<SetStateAction<CategoryDraft>>;
  setComboDraft: Dispatch<SetStateAction<ComboDraft>>;
  setPromotions: Dispatch<SetStateAction<PromotionSettings | null>>;
};

export const emptyCategoryDraft: CategoryDraft = {
  accent: '#0f766e',
  name: '',
};

export const emptyComboDraft: ComboDraft = {
  name: '',
  price: '',
  productIds: [],
};

export function useAdminPromotionsController({
  adminCategories,
  categoryDraft,
  comboDraft,
  onRecordAudit,
  products,
  promotions,
  setAdminCategories,
  setCategoryDraft,
  setComboDraft,
  setPromotions,
}: UseAdminPromotionsControllerParams) {
  const persistCategories = async (nextCategories: Category[]) => {
    setAdminCategories(nextCategories);
    await saveCategories(nextCategories);
  };

  const persistPromotions = async (nextPromotions: PromotionSettings) => {
    setPromotions(nextPromotions);
    await savePromotions(nextPromotions);
  };

  const saveCategoryDraft = async () => {
    const name = categoryDraft.name.trim();

    if (!name) {
      Alert.alert('Categoria incompleta', 'Ingresa un nombre para la categoria.');
      return;
    }

    const nextCategory: Category = {
      accent: categoryDraft.accent || '#0f766e',
      id: createCategoryId(name),
      name,
    };

    await persistCategories([...adminCategories.filter((category) => category.id !== nextCategory.id), nextCategory]);
    await onRecordAudit('category_created', 'category', nextCategory.id, nextCategory.name);
    setCategoryDraft(emptyCategoryDraft);
  };

  const removeCategory = async (categoryId: string) => {
    if (categoryId === 'all') {
      return;
    }

    const isCategoryInUse = products.some((product) => product.categoryId === categoryId);

    if (isCategoryInUse) {
      Alert.alert('Categoria en uso', 'Primero mueve u oculta los productos de esta categoria.');
      return;
    }

    const category = adminCategories.find((item) => item.id === categoryId);
    await persistCategories(adminCategories.filter((category) => category.id !== categoryId));
    await onRecordAudit('category_deleted', 'category', categoryId, category?.name ?? categoryId);
  };

  const updatePromotionField = async (field: 'bannerTitle' | 'bannerText', value: string) => {
    if (!promotions) {
      return;
    }

    await persistPromotions({ ...promotions, [field]: value });
  };

  const updateCouponField = async (field: keyof PromotionSettings['coupon'], value: string | boolean) => {
    if (!promotions) {
      return;
    }

    const nextCoupon = {
      ...promotions.coupon,
      [field]: typeof value === 'boolean' ? value : field === 'code' ? value : Number(value) || 0,
    };

    await persistPromotions({ ...promotions, coupon: nextCoupon });
  };

  const updateInactivePromotionField = async (
    field: keyof PromotionSettings['inactiveCustomerPromotion'],
    value: string | boolean,
  ) => {
    if (!promotions) {
      return;
    }

    const nextInactivePromotion = {
      ...promotions.inactiveCustomerPromotion,
      [field]: typeof value === 'boolean' ? value : Math.max(1, Number(value) || 1),
    };

    await persistPromotions({ ...promotions, inactiveCustomerPromotion: nextInactivePromotion });
  };

  const updateWhatsappTemplate = async (segment: CustomerCrmTag, value: string) => {
    if (!promotions) {
      return;
    }

    await persistPromotions({
      ...promotions,
      whatsappTemplates: {
        ...promotions.whatsappTemplates,
        [segment]: value,
      },
    });
  };

  const updateOfferScheduleField = async (
    field: keyof PromotionSettings['offerSchedule'],
    value: string | boolean,
  ) => {
    if (!promotions) {
      return;
    }

    await persistPromotions({
      ...promotions,
      offerSchedule: {
        ...promotions.offerSchedule,
        [field]: value,
      },
    });
  };

  const togglePromotionProduct = async (field: 'featuredProductIds' | 'offerProductIds', productId: string) => {
    if (!promotions) {
      return;
    }

    const currentIds = promotions[field];
    const isAdding = !currentIds.includes(productId);

    if (field === 'offerProductIds' && isAdding) {
      const product = products.find((item) => item.id === productId);
      const signal = product ? evaluateProductPricing(product) : undefined;

      if (signal?.status === 'blocked') {
        Alert.alert(
          'Oferta bloqueada por margen',
          `${product?.name ?? productId} no puede entrar en ofertas hasta llegar a ${formatCurrency(signal.minAllowedPrice)}.`,
        );
        return;
      }
    }

    const nextIds = currentIds.includes(productId)
      ? currentIds.filter((currentId) => currentId !== productId)
      : [...currentIds, productId];

    await persistPromotions({ ...promotions, [field]: nextIds });
  };

  const toggleWeeklyCampaignActive = async (campaignId: string) => {
    if (!promotions) {
      return;
    }

    await persistPromotions({
      ...promotions,
      weeklyCampaigns: promotions.weeklyCampaigns.map((campaign) =>
        campaign.id === campaignId ? { ...campaign, active: !campaign.active } : campaign,
      ),
    });
    await onRecordAudit('weekly_campaign_toggled', 'promotion', campaignId, campaignId);
  };

  const toggleComboProduct = (productId: string) => {
    setComboDraft((current) => ({
      ...current,
      productIds: current.productIds.includes(productId)
        ? current.productIds.filter((currentId) => currentId !== productId)
        : [...current.productIds, productId],
    }));
  };

  const saveComboDraft = async () => {
    if (!promotions) {
      return;
    }

    const price = Number(comboDraft.price);

    if (!comboDraft.name.trim() || Number.isNaN(price) || price <= 0 || comboDraft.productIds.length < 2) {
      Alert.alert('Combo incompleto', 'Ingresa nombre, precio y al menos dos productos.');
      return;
    }

    const guard = evaluateComboMarginGuard(
      {
        active: true,
        id: 'draft',
        name: comboDraft.name.trim(),
        price,
        productIds: comboDraft.productIds,
      },
      products,
    );

    if (guard.status === 'blocked') {
      Alert.alert(
        'Combo bloqueado por margen',
        `${guard.reason} Precio minimo sugerido: ${formatCurrency(guard.minAllowedPrice)}.`,
      );
      return;
    }

    const nextCombo: PromoCombo = {
      active: true,
      id: createComboId(),
      name: comboDraft.name.trim(),
      price,
      productIds: comboDraft.productIds,
    };

    await persistPromotions({ ...promotions, combos: [nextCombo, ...promotions.combos].slice(0, 8) });
    await onRecordAudit('combo_created', 'promotion', nextCombo.id, nextCombo.name);
    setComboDraft(emptyComboDraft);
  };

  const toggleComboActive = async (comboId: string) => {
    if (!promotions) {
      return;
    }

    const currentCombo = promotions.combos.find((combo) => combo.id === comboId);

    if (currentCombo && !currentCombo.active) {
      const guard = evaluateComboMarginGuard({ ...currentCombo, active: true }, products);

      if (guard.status === 'blocked') {
        Alert.alert(
          'No se puede activar',
          `${guard.reason} Sube el precio del combo a ${formatCurrency(guard.minAllowedPrice)} o ajusta costos.`,
        );
        return;
      }
    }

    await persistPromotions({
      ...promotions,
      combos: promotions.combos.map((combo) => (combo.id === comboId ? { ...combo, active: !combo.active } : combo)),
    });
    await onRecordAudit('combo_visibility_changed', 'promotion', comboId, comboId);
  };

  const removeCombo = async (comboId: string) => {
    if (!promotions) {
      return;
    }

    await persistPromotions({
      ...promotions,
      combos: promotions.combos.filter((combo) => combo.id !== comboId),
    });
    await onRecordAudit('combo_deleted', 'promotion', comboId, comboId);
  };

  return {
    removeCategory,
    removeCombo,
    saveCategoryDraft,
    saveComboDraft,
    toggleComboActive,
    toggleComboProduct,
    togglePromotionProduct,
    toggleWeeklyCampaignActive,
    updateCouponField,
    updateInactivePromotionField,
    updateOfferScheduleField,
    updatePromotionField,
    updateWhatsappTemplate,
  };
}
