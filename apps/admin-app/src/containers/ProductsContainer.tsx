import { useMemo } from 'react';

import type { FilterChipRowItem } from '@appmayda/shared/admin';
import { isProductArchived } from '@appmayda/shared/admin';
import { ProductsModule, type ProductsModuleProps } from '../modules/ProductsModule';
import type { ProductFilter } from '../types/admin';

type ProductsDerivedProps = Pick<ProductsModuleProps, 'categoryFilterItems' | 'productFilterItems'>;

export type ProductsContainerProps = Omit<
  ProductsModuleProps,
  keyof ProductsDerivedProps
> & {
  categoryCounts: Record<string, number>;
};

export function ProductsContainer(props: ProductsContainerProps) {
  const productFilterItems = useMemo<Array<FilterChipRowItem<ProductFilter>>>(
    () => [
      { label: 'Todos', meta: String(props.products.filter((product) => !isProductArchived(product)).length), value: 'all' },
      { label: 'Activos', meta: String(props.products.filter((product) => product.active && !isProductArchived(product)).length), value: 'active' },
      { label: 'Riesgo', meta: String(props.stockRiskProducts.length), value: 'risk' },
      { label: 'Stock bajo', meta: String(props.lowStockProducts.length), value: 'low' },
      { label: 'Pausados', meta: String(props.products.filter((product) => !product.active && !isProductArchived(product)).length), value: 'hidden' },
      { label: 'Archivados', meta: String(props.products.filter(isProductArchived).length), value: 'archived' },
    ],
    [props.lowStockProducts.length, props.products, props.stockRiskProducts.length],
  );
  const categoryFilterItems = useMemo<Array<FilterChipRowItem<string>>>(
    () =>
      props.adminCategories.map((category) => ({
        accent: category.accent,
        label: category.name,
        meta: String(props.categoryCounts[category.id] ?? 0),
        value: category.id,
      })),
    [props.adminCategories, props.categoryCounts],
  );
  const derivedProps: ProductsDerivedProps = {
    categoryFilterItems,
    productFilterItems,
  };

  return <ProductsModule {...props} {...derivedProps} />;
}
