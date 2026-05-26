import { useMemo } from 'react';

import {
  buildReplacementSuggestions,
  deriveCustomerAddresses,
  isPromoScheduleActive,
  type CartProductLine,
  type Category,
  type CustomerAddress,
  type OrderItemSnapshot,
  type Product,
  type SavedOrder,
} from '@appmayda/shared/customer';
import type { PromotionSettings } from '@appmayda/shared/catalog';

export type CustomerBenefitStats = {
  lastOrder?: SavedOrder;
  level: 'Nuevo' | 'Frecuente' | 'Preferente';
  nextBenefit: string;
  orderCount: number;
  progress: number;
  remainingAmount: number;
  totalSpent: number;
};

type UseCustomerCatalogParams = {
  cartItems: CartProductLine[];
  cartProductIds: Set<string>;
  catalogCategories: Category[];
  catalogProducts: Product[];
  favoriteProductIds: string[];
  promotions: PromotionSettings | null;
  replacementRequestItems: OrderItemSnapshot[];
  savedCustomerAddresses: CustomerAddress[];
  savedCustomerProfile: Parameters<typeof deriveCustomerAddresses>[0]['profile'];
  savedOrders: SavedOrder[];
  selectedProduct: Product | null;
};

export function useCustomerCatalog({
  cartItems,
  cartProductIds,
  catalogCategories,
  catalogProducts,
  favoriteProductIds,
  promotions,
  replacementRequestItems,
  savedCustomerAddresses,
  savedCustomerProfile,
  savedOrders,
  selectedProduct,
}: UseCustomerCatalogParams) {
  const customerBenefitStats = useMemo<CustomerBenefitStats>(() => {
    const billableOrders = savedOrders
      .filter((order) => order.status !== 'cancelled')
      .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));
    const totalSpent = billableOrders.reduce((total, order) => total + order.total, 0);
    const orderCount = billableOrders.length;
    const level: CustomerBenefitStats['level'] =
      orderCount >= 5 || totalSpent >= 200 ? 'Preferente' : orderCount >= 2 || totalSpent >= 80 ? 'Frecuente' : 'Nuevo';
    const nextTarget = level === 'Nuevo' ? 80 : level === 'Frecuente' ? 200 : totalSpent || 1;
    const remainingAmount = Math.max(0, nextTarget - totalSpent);
    const nextBenefit =
      level === 'Preferente'
        ? 'Cliente con mayor prioridad'
        : level === 'Frecuente'
          ? 'Camino a beneficios preferentes'
          : 'Camino a cliente frecuente';

    return {
      lastOrder: billableOrders[0],
      level,
      nextBenefit,
      orderCount,
      progress: Math.min(1, totalSpent / nextTarget),
      remainingAmount,
      totalSpent,
    };
  }, [savedOrders]);

  const cartCategoryIds = useMemo(() => {
    return new Set(cartItems.map((line) => line.product.categoryId));
  }, [cartItems]);

  const favoriteProducts = useMemo(() => {
    return favoriteProductIds
      .map((productId) => catalogProducts.find((product) => product.id === productId && product.active))
      .filter((product): product is Product => Boolean(product))
      .slice(0, 8);
  }, [catalogProducts, favoriteProductIds]);

  const customerAddresses = useMemo<CustomerAddress[]>(() => {
    return deriveCustomerAddresses({
      orders: savedOrders,
      profile: savedCustomerProfile,
      storedAddresses: savedCustomerAddresses,
    }).slice(0, 6);
  }, [savedCustomerAddresses, savedCustomerProfile, savedOrders]);

  const cartRecommendations = useMemo(() => {
    if (cartItems.length === 0) {
      return [];
    }

    return [...catalogProducts]
      .filter((product) => product.active && product.stock > 0 && !cartProductIds.has(product.id))
      .sort((first, second) => {
        const firstRelated = cartCategoryIds.has(first.categoryId) ? 1 : 0;
        const secondRelated = cartCategoryIds.has(second.categoryId) ? 1 : 0;

        if (firstRelated !== secondRelated) {
          return secondRelated - firstRelated;
        }

        return (second.soldCount ?? 0) - (first.soldCount ?? 0);
      })
      .slice(0, 3);
  }, [cartCategoryIds, cartItems.length, cartProductIds, catalogProducts]);

  const replacementSuggestions = useMemo(() => {
    return buildReplacementSuggestions(replacementRequestItems, catalogProducts);
  }, [catalogProducts, replacementRequestItems]);

  const topSellingProducts = useMemo(() => {
    return [...catalogProducts]
      .filter((product) => product.active && product.stock > 0)
      .sort((first, second) => (second.soldCount ?? 0) - (first.soldCount ?? 0))
      .slice(0, 5);
  }, [catalogProducts]);

  const isOfferCampaignLive = useMemo(() => {
    return promotions ? isPromoScheduleActive(promotions.offerSchedule) : true;
  }, [promotions]);

  const activeOfferProductIds = useMemo(() => {
    return new Set(isOfferCampaignLive ? promotions?.offerProductIds ?? [] : []);
  }, [isOfferCampaignLive, promotions]);

  const offerProducts = useMemo(() => {
    return [...catalogProducts]
      .filter(
        (product) =>
          product.active &&
          product.stock > 0 &&
          Boolean(product.oldPrice || product.tag === 'Oferta' || activeOfferProductIds.has(product.id)),
      )
      .sort((first, second) => {
        const firstDiscount = first.oldPrice ? first.oldPrice - first.price : 0;
        const secondDiscount = second.oldPrice ? second.oldPrice - second.price : 0;
        return secondDiscount - firstDiscount;
      })
      .slice(0, 5);
  }, [activeOfferProductIds, catalogProducts]);

  const quickBuyProducts = useMemo(() => {
    return [...catalogProducts]
      .filter((product) => product.active && product.stock > 0)
      .sort((first, second) => {
        const firstScore = (first.soldCount ?? 0) * 2 + Math.min(first.stock, 20);
        const secondScore = (second.soldCount ?? 0) * 2 + Math.min(second.stock, 20);
        return secondScore - firstScore;
      })
      .slice(0, 4);
  }, [catalogProducts]);

  const personalizedProducts = useMemo(() => {
    const categoryScores = new Map<string, number>();

    savedOrders.slice(0, 8).forEach((order) => {
      order.items.forEach((item) => {
        const product = catalogProducts.find((catalogProduct) => catalogProduct.id === item.productId);

        if (product) {
          categoryScores.set(product.categoryId, (categoryScores.get(product.categoryId) ?? 0) + item.quantity);
        }
      });
    });

    if (categoryScores.size === 0) {
      return [];
    }

    return [...catalogProducts]
      .filter((product) => product.active && product.stock > 0 && categoryScores.has(product.categoryId))
      .sort((first, second) => {
        const scoreDiff = (categoryScores.get(second.categoryId) ?? 0) - (categoryScores.get(first.categoryId) ?? 0);

        if (scoreDiff !== 0) {
          return scoreDiff;
        }

        return (second.soldCount ?? 0) - (first.soldCount ?? 0);
      })
      .slice(0, 5);
  }, [catalogProducts, savedOrders]);

  const promotedProducts = useMemo(() => {
    const featuredIds = promotions?.featuredProductIds ?? [];

    return featuredIds
      .map((productId) => catalogProducts.find((product) => product.id === productId && product.active && product.stock > 0))
      .filter((product): product is Product => Boolean(product))
      .slice(0, 5);
  }, [catalogProducts, promotions]);

  const promoCombos = useMemo(() => {
    return (promotions?.combos ?? []).filter((combo) => combo.active && combo.productIds.length > 0);
  }, [promotions]);

  const featuredProducts = useMemo(() => {
    return promotedProducts.length > 0
      ? promotedProducts
      : catalogProducts.filter((product) => product.tag && product.active).slice(0, 3);
  }, [catalogProducts, promotedProducts]);

  const selectedProductCategoryName = useMemo(() => {
    if (!selectedProduct) {
      return 'Catalogo';
    }

    return catalogCategories.find((category) => category.id === selectedProduct.categoryId)?.name ?? 'Catalogo';
  }, [catalogCategories, selectedProduct]);

  const selectedProductAlternatives = useMemo(() => {
    if (!selectedProduct) {
      return [];
    }

    return catalogProducts
      .filter(
        (product) =>
          product.active &&
          product.stock > 0 &&
          product.id !== selectedProduct.id &&
          product.categoryId === selectedProduct.categoryId,
      )
      .slice(0, 3);
  }, [catalogProducts, selectedProduct]);

  return {
    cartRecommendations,
    customerAddresses,
    customerBenefitStats,
    favoriteProducts,
    featuredProducts,
    offerProducts,
    personalizedProducts,
    promoCombos,
    quickBuyProducts,
    replacementSuggestions,
    selectedProductAlternatives,
    selectedProductCategoryName,
    topSellingProducts,
  };
}
