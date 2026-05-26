import { useMemo } from 'react';

import { CatalogScreen, type CatalogScreenProps } from '../../screens/customer/CatalogScreen';
import {
  buildCatalogSearchSuggestions,
  isPromoScheduleActive,
  productMatchesCatalogSearch,
} from '@appmayda/shared/customer';

type CatalogDerivedProps = Pick<
  CatalogScreenProps,
  'categoryCounts' | 'categoryRecommendedProducts' | 'dealProduct' | 'searchSuggestions' | 'visibleProducts'
>;

export type CatalogContainerProps = Omit<CatalogScreenProps, keyof CatalogDerivedProps>;

export function CatalogContainer(props: CatalogContainerProps) {
  const isOfferCampaignLive = props.promotions ? isPromoScheduleActive(props.promotions.offerSchedule) : true;
  const activeOfferProductIds = useMemo(
    () => new Set(isOfferCampaignLive ? props.promotions?.offerProductIds ?? [] : []),
    [isOfferCampaignLive, props.promotions],
  );
  const categoryRecommendedProducts = useMemo(() => {
    return [...props.catalogProducts]
      .filter((product) => {
        const matchesCategory = props.selectedCategory === 'all' || product.categoryId === props.selectedCategory;
        return product.active && product.stock > 0 && matchesCategory;
      })
      .sort((first, second) => (second.rating ?? 0) - (first.rating ?? 0))
      .slice(0, 5);
  }, [props.catalogProducts, props.selectedCategory]);
  const visibleProducts = useMemo(() => {
    const filteredProducts = props.catalogProducts.filter((product) => {
      const categoryName = props.catalogCategories.find((category) => category.id === product.categoryId)?.name ?? '';
      const matchesCategory = props.selectedCategory === 'all' || product.categoryId === props.selectedCategory;
      const matchesSearch = productMatchesCatalogSearch({
        categoryName,
        product,
        searchTerm: props.searchTerm,
      });
      const hasOfferSignal = Boolean(
        product.oldPrice || product.tag === 'Oferta' || activeOfferProductIds.has(product.id),
      );
      const matchesSortFilter =
        (props.catalogSort !== 'offers' || hasOfferSignal) &&
        (props.catalogSort !== 'stock' || product.stock > 0);

      return matchesCategory && matchesSearch && matchesSortFilter && product.active;
    });

    const sortedProducts = [...filteredProducts];

    if (props.catalogSort === 'popular') {
      sortedProducts.sort((first, second) => (second.soldCount ?? 0) - (first.soldCount ?? 0));
    }

    if (props.catalogSort === 'priceAsc') {
      sortedProducts.sort((first, second) => first.price - second.price);
    }

    if (props.catalogSort === 'priceDesc') {
      sortedProducts.sort((first, second) => second.price - first.price);
    }

    if (props.catalogSort === 'offers') {
      sortedProducts.sort((first, second) => {
        const firstOffer = Boolean(first.oldPrice || first.tag === 'Oferta' || activeOfferProductIds.has(first.id));
        const secondOffer = Boolean(second.oldPrice || second.tag === 'Oferta' || activeOfferProductIds.has(second.id));
        return Number(secondOffer) - Number(firstOffer);
      });
    }

    if (props.catalogSort === 'stock') {
      sortedProducts.sort((first, second) => second.stock - first.stock);
    }

    return sortedProducts;
  }, [
    activeOfferProductIds,
    props.catalogCategories,
    props.catalogProducts,
    props.catalogSort,
    props.searchTerm,
    props.selectedCategory,
  ]);
  const categoryCounts = useMemo(() => {
    const counts = props.catalogCategories.reduce<Record<string, number>>(
      (accumulator, category) => ({ ...accumulator, [category.id]: 0 }),
      {},
    );

    counts.all = props.catalogProducts.filter((product) => product.active).length;
    props.catalogProducts.forEach((product) => {
      if (product.active) {
        counts[product.categoryId] = (counts[product.categoryId] ?? 0) + 1;
      }
    });

    return counts;
  }, [props.catalogCategories, props.catalogProducts]);
  const searchSuggestions = useMemo(
    () =>
      buildCatalogSearchSuggestions({
        categories: props.catalogCategories,
        products: props.catalogProducts,
        searchTerm: props.searchTerm,
      }),
    [props.catalogCategories, props.catalogProducts, props.searchTerm],
  );
  const derivedProps: CatalogDerivedProps = {
    categoryCounts,
    categoryRecommendedProducts,
    dealProduct: props.featuredProducts[0] ?? props.catalogProducts[0],
    searchSuggestions,
    visibleProducts,
  };

  return <CatalogScreen {...props} {...derivedProps} />;
}
