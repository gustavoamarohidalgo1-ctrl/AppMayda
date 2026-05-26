import type { ComponentType, Dispatch, SetStateAction } from 'react';
import { Image, type ImageStyle, Pressable, ScrollView, Text, View } from 'react-native';
import {
  ShieldCheck,
  Store,
} from 'lucide-react-native';

import type { CustomerBenefitStats } from '../../hooks/customer/useCustomerCatalog';
import type { CatalogSort, CatalogSortOption } from '../../constants/customerOptions';
import type { CustomerStyles } from '../../styles/customerStyles';
import { FilterChipRow } from '@appmayda/shared/customer';
import { SearchBar } from '@appmayda/shared/customer';
import { SectionHeader } from '@appmayda/shared/components/ui';
import type { getStoreOpenState } from '@appmayda/shared/customer';
import type { SavedOrder } from '@appmayda/shared/customer';
import type { PromoCombo, PromotionSettings } from '@appmayda/shared/customer';
import type { Category, CheckoutForm, Product } from '@appmayda/shared/customer';
import type { CatalogSearchSuggestion } from '@appmayda/shared/customer';
import { CustomerHomeScreen } from './CustomerHomeScreen';
import type { CustomerScreen } from './CustomerScreens';

type StoreStatus = ReturnType<typeof getStoreOpenState>;

type EmptyStateProps = {
  actionLabel: string;
  onAction: () => void;
  text: string;
  title: string;
};

type CatalogScreenComponents = {
  CatalogSkeleton: ComponentType<Record<string, never>>;
  EmptyState: ComponentType<EmptyStateProps>;
  InlineNotice: ComponentType<{ text: string; title: string }>;
  ProductCard: ComponentType<{ onAdd: () => void; onOpen: () => void; product: Product }>;
};

export type CatalogScreenProps = CatalogScreenComponents & {
  BUSINESS_NAME: string;
  DELIVERY_PROMISE: string;
  addComboToCart: (combo: PromoCombo) => void;
  addToCart: (product: Product) => void;
  cartCount: number;
  catalogCategories: Category[];
  catalogError: string;
  catalogProducts: Product[];
  catalogSort: CatalogSort;
  catalogSortOptions: CatalogSortOption[];
  categoryCounts: Record<string, number>;
  categoryRecommendedProducts: Product[];
  customerBenefitStats: CustomerBenefitStats;
  dealProduct: Product;
  favoriteProducts: Product[];
  featuredProducts: Product[];
  formatCurrency: (value: number) => string;
  isCartHydrated: boolean;
  offerProducts: Product[];
  personalizedProducts: Product[];
  promoCombos: PromoCombo[];
  promotions: PromotionSettings | null;
  quickBuyProducts: Product[];
  repeatOrder: (order: SavedOrder, targetScreen?: CustomerScreen) => void;
  savedCustomerProfile: CheckoutForm | null;
  savedOrders: SavedOrder[];
  searchTerm: string;
  searchSuggestions: CatalogSearchSuggestion[];
  selectedCategory: string;
  setCatalogSort: Dispatch<SetStateAction<CatalogSort>>;
  setScreen: Dispatch<SetStateAction<CustomerScreen>>;
  setSearchTerm: Dispatch<SetStateAction<string>>;
  setSelectedCategory: Dispatch<SetStateAction<string>>;
  setSelectedProduct: Dispatch<SetStateAction<Product | null>>;
  storeStatus: StoreStatus;
  styles: CustomerStyles;
  toggleFavoriteProduct: (productId: string) => void;
  topSellingProducts: Product[];
  visibleProducts: Product[];
};

export function CatalogScreen(props: CatalogScreenProps) {
  const {
    addComboToCart,
    addToCart,
    BUSINESS_NAME,
    cartCount,
    catalogCategories,
    catalogError,
    catalogProducts,
    CatalogSkeleton,
    catalogSort,
    catalogSortOptions,
    categoryCounts,
    categoryRecommendedProducts,
    customerBenefitStats,
    dealProduct,
    DELIVERY_PROMISE,
    EmptyState,
    favoriteProducts,
    featuredProducts,
    formatCurrency,
    InlineNotice,
    isCartHydrated,
    offerProducts,
    personalizedProducts,
    ProductCard,
    promoCombos,
    promotions,
    quickBuyProducts,
    repeatOrder,
    savedCustomerProfile,
    savedOrders,
    searchTerm,
    searchSuggestions,
    selectedCategory,
    setCatalogSort,
    setScreen,
    setSearchTerm,
    setSelectedCategory,
    setSelectedProduct,
    storeStatus,
    styles,
    toggleFavoriteProduct,
    topSellingProducts,
    visibleProducts,
  } = props;

  return (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, cartCount > 0 && styles.scrollContentWithCartDock]}
      keyboardShouldPersistTaps="handled"
    showsVerticalScrollIndicator={false}
  >
      {catalogError ? <InlineNotice title="Modo respaldo" text={catalogError} /> : null}

      <View style={styles.heroShell}>
        <Image resizeMode="cover" source={{ uri: dealProduct.imageUrl }} style={styles.heroBackdrop as ImageStyle} />
        <View style={styles.heroVeil} />
        <View style={styles.heroContent}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroBrandRow}>
              <View style={styles.storeIconBox}>
                <Store color="#ffffff" size={24} strokeWidth={2.4} />
              </View>
              <View>
                <View style={styles.statusRow}>
                  <View style={[styles.statusDot, !storeStatus.isOpen && styles.statusDotClosed]} />
                  <Text style={styles.statusText}>{storeStatus.label}</Text>
                </View>
                <Text style={styles.heroStoreName}>{BUSINESS_NAME}</Text>
              </View>
            </View>
            <View style={styles.heroBadge}>
              <ShieldCheck color="#bbf7d0" size={16} />
              <Text style={styles.heroBadgeText}>Verificado</Text>
            </View>
          </View>

          <View style={styles.heroMain}>
            <View style={styles.heroCopy}>
              <Text style={styles.heroTitle}>Tu compra lista sin complicarte</Text>
              <Text style={styles.heroSubtitle}>Pedido rapido, pago facil y despacho coordinado</Text>
            </View>
            <Pressable style={styles.heroDealCard} onPress={() => setSelectedProduct(dealProduct)}>
              <Text style={styles.heroDealLabel}>Destacado</Text>
              <Text numberOfLines={1} style={styles.heroDealName}>{dealProduct.name}</Text>
              <Text style={styles.heroDealPrice}>{formatCurrency(dealProduct.price)}</Text>
            </Pressable>
          </View>

          <View style={styles.heroStats}>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatValue}>{catalogProducts.length}</Text>
              <Text style={styles.heroStatLabel}>productos</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatValue}>{DELIVERY_PROMISE}</Text>
              <Text style={styles.heroStatLabel}>entrega</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatValue}>3</Text>
              <Text style={styles.heroStatLabel}>pagos</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.searchSection}>
        <SearchBar
          placeholder="Buscar producto"
          testID="catalog-search-input"
          value={searchTerm}
          containerStyle={styles.searchBox}
          inputStyle={styles.searchInput}
          onChangeText={setSearchTerm}
        />
        {searchSuggestions.length > 0 ? (
          <View style={styles.searchSuggestionRow}>
            {searchSuggestions.map((suggestion) => (
              <Pressable
                key={`${suggestion.type}-${suggestion.value}`}
                style={styles.searchSuggestionChip}
                onPress={() => {
                  if (suggestion.type === 'category' && suggestion.categoryId) {
                    setSelectedCategory(suggestion.categoryId);
                    setSearchTerm('');
                    return;
                  }

                  setSearchTerm(suggestion.value);
                }}
              >
                <Text style={styles.searchSuggestionType}>
                  {suggestion.type === 'category' ? 'Categoria' : 'Producto'}
                </Text>
                <Text numberOfLines={1} style={styles.searchSuggestionText}>
                  {suggestion.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      <FilterChipRow
        showIcon={false}
        contentContainerStyle={styles.categoryRow}
        items={catalogCategories.map((category) => ({
          accent: category.accent,
          label: category.name,
          meta: String(categoryCounts[category.id] ?? 0),
          value: category.id,
        }))}
        selectedValue={selectedCategory}
        onSelect={setSelectedCategory}
      />

      <CustomerHomeScreen
        addComboToCart={addComboToCart}
        addToCart={addToCart}
        catalogProducts={catalogProducts}
        catalogSort={catalogSort}
        catalogSortOptions={catalogSortOptions}
        categoryRecommendedProducts={categoryRecommendedProducts}
        customerBenefitStats={customerBenefitStats}
        dealProduct={dealProduct}
        favoriteProducts={favoriteProducts}
        featuredProducts={featuredProducts}
        offerProducts={offerProducts}
        personalizedProducts={personalizedProducts}
        promoCombos={promoCombos}
        promotions={promotions}
        quickBuyProducts={quickBuyProducts}
        repeatOrder={repeatOrder}
        savedCustomerProfile={savedCustomerProfile}
        savedOrders={savedOrders}
        selectedCategory={selectedCategory}
        setCatalogSort={setCatalogSort}
        setScreen={setScreen}
        setSelectedCategory={setSelectedCategory}
        setSelectedProduct={setSelectedProduct}
        storeStatus={storeStatus}
        styles={styles}
        toggleFavoriteProduct={toggleFavoriteProduct}
        topSellingProducts={topSellingProducts}
      />

      <SectionHeader
        title="Catalogo"
        caption={`${visibleProducts.length} productos disponibles`}
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
        action={
          <View style={styles.viewModeBadge}>
            <Text style={styles.viewModeText}>Grilla</Text>
          </View>
        }
      />

      {!isCartHydrated ? (
        <CatalogSkeleton />
      ) : (
        <View style={styles.productGrid}>
          {visibleProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onAdd={() => addToCart(product)}
              onOpen={() => setSelectedProduct(product)}
            />
          ))}
        </View>
      )}

      {isCartHydrated && visibleProducts.length === 0 ? (
        <EmptyState
          title="Sin resultados"
          text="Prueba con otro nombre o cambia de categoria."
          actionLabel="Ver todo"
          onAction={() => {
            setCatalogSort('recommended');
            setSelectedCategory('all');
            setSearchTerm('');
          }}
        />
      ) : null}
    </ScrollView>
  );
}
