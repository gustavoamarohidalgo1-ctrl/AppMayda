import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { Image, type ImageStyle, Pressable, ScrollView, Text, View } from 'react-native';
import {
  ChevronRight,
  Clock3,
  CreditCard,
  Heart,
  Package,
  Plus,
  ReceiptText,
  RotateCcw,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Truck,
  User,
} from 'lucide-react-native';

import type { CustomerBenefitStats } from '../../hooks/customer/useCustomerCatalog';
import type { CatalogSort, CatalogSortOption } from '../../constants/customerOptions';
import type { CustomerStyles } from '../../styles/customerStyles';
import {
  FilterChipRow,
  ProductShelf,
  formatCurrency,
  type CheckoutForm,
  type Product,
  type PromoCombo,
  type PromoSchedule,
  type PromotionSettings,
  type SavedOrder,
} from '@appmayda/shared/customer';
import type { getStoreOpenState } from '@appmayda/shared/customer';
import { customerOrderStatusMeta } from '../../utils/customerOrderMeta';
import type { CustomerScreen } from './CustomerScreens';

type StoreStatus = ReturnType<typeof getStoreOpenState>;

type CustomerHomeScreenProps = {
  addComboToCart: (combo: PromoCombo) => void;
  addToCart: (product: Product) => void;
  catalogSort: CatalogSort;
  catalogSortOptions: CatalogSortOption[];
  catalogProducts: Product[];
  categoryRecommendedProducts: Product[];
  customerBenefitStats: CustomerBenefitStats;
  dealProduct: Product;
  favoriteProducts: Product[];
  featuredProducts: Product[];
  offerProducts: Product[];
  personalizedProducts: Product[];
  promoCombos: PromoCombo[];
  promotions: PromotionSettings | null;
  quickBuyProducts: Product[];
  repeatOrder: (order: SavedOrder, targetScreen?: CustomerScreen) => void;
  savedCustomerProfile: CheckoutForm | null;
  savedOrders: SavedOrder[];
  selectedCategory: string;
  setCatalogSort: Dispatch<SetStateAction<CatalogSort>>;
  setScreen: Dispatch<SetStateAction<CustomerScreen>>;
  setSelectedCategory: Dispatch<SetStateAction<string>>;
  setSelectedProduct: Dispatch<SetStateAction<Product | null>>;
  storeStatus: StoreStatus;
  styles: CustomerStyles;
  toggleFavoriteProduct: (productId: string) => void;
  topSellingProducts: Product[];
};

const formatScheduleDate = (value: string) => {
  if (!value) {
    return '';
  }

  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}` : value;
};

const getPromoScheduleText = (schedule: PromoSchedule) => {
  if (!schedule.active) {
    return '';
  }

  if (!schedule.startDate && !schedule.endDate) {
    return schedule.label;
  }

  const start = formatScheduleDate(schedule.startDate) || 'hoy';
  const end = formatScheduleDate(schedule.endDate) || 'sin fecha limite';

  return `${schedule.label}: ${start} - ${end}`;
};

export function CustomerHomeScreen({
  addComboToCart,
  addToCart,
  catalogSort,
  catalogSortOptions,
  catalogProducts,
  categoryRecommendedProducts,
  customerBenefitStats,
  dealProduct,
  favoriteProducts,
  featuredProducts,
  offerProducts,
  personalizedProducts,
  promoCombos,
  promotions,
  quickBuyProducts,
  repeatOrder,
  savedCustomerProfile,
  savedOrders,
  selectedCategory,
  setCatalogSort,
  setScreen,
  setSelectedCategory,
  setSelectedProduct,
  storeStatus,
  styles,
  toggleFavoriteProduct,
  topSellingProducts,
}: CustomerHomeScreenProps) {
  return (
    <>
      <HomeActionPanel
        favoriteCount={favoriteProducts.length}
        hasLastOrder={Boolean(customerBenefitStats.lastOrder)}
        offerCount={offerProducts.length}
        styles={styles}
        onOpenOrders={() => setScreen('orders')}
        onRepeatLastOrder={
          customerBenefitStats.lastOrder ? () => repeatOrder(customerBenefitStats.lastOrder as SavedOrder) : undefined
        }
        onShowOffers={() => {
          setCatalogSort('offers');
          setSelectedCategory('all');
        }}
      />

      <ShoppingPathPanel
        hasFavorites={favoriteProducts.length > 0}
        hasLastOrder={Boolean(customerBenefitStats.lastOrder)}
        styles={styles}
      />

      <TodayHighlightsPanel
        dealProduct={dealProduct}
        essentialProduct={quickBuyProducts[0]}
        offerProduct={offerProducts[0]}
        styles={styles}
        onAdd={addToCart}
        onOpen={setSelectedProduct}
      />

      <View style={styles.infoGrid}>
        <InfoTile icon={<Clock3 color="#0f766e" size={18} />} label="Horario" styles={styles} value={storeStatus.detail} />
        <InfoTile icon={<Truck color="#0f766e" size={18} />} label="Delivery" styles={styles} value="Coordinar al pedido" />
        <InfoTile icon={<CreditCard color="#2563eb" size={18} />} label="Pagos" styles={styles} value="Efectivo, Yape, Plin" />
      </View>

      {savedOrders.length > 0 ? (
        <RecentOrdersPanel
          orders={savedOrders.slice(0, 1)}
          styles={styles}
          onOpenOrders={() => setScreen('orders')}
          onRepeatOrder={repeatOrder}
        />
      ) : null}

      {savedCustomerProfile || savedOrders.length > 0 ? (
        <LoyaltyPanel
          customerName={savedCustomerProfile?.name}
          stats={customerBenefitStats}
          styles={styles}
          onOpenOrders={() => setScreen('orders')}
          onRepeatLastOrder={
            customerBenefitStats.lastOrder ? () => repeatOrder(customerBenefitStats.lastOrder as SavedOrder) : undefined
          }
        />
      ) : null}

      {promotions ? <PromoBanner promotions={promotions} styles={styles} /> : null}

      <FavoriteProductsPanel
        favoriteProducts={favoriteProducts}
        styles={styles}
        onAdd={addToCart}
        onOpen={setSelectedProduct}
        onToggleFavorite={toggleFavoriteProduct}
      />

      <Pressable style={styles.dealCard} onPress={() => setSelectedProduct(dealProduct)}>
        <View style={styles.dealIcon}>
          <Sparkles color="#f59e0b" size={22} strokeWidth={2.4} />
        </View>
        <View style={styles.dealCopy}>
          <Text style={styles.dealLabel}>Recomendado para hoy</Text>
          <Text numberOfLines={1} style={styles.dealTitle}>
            {dealProduct.name}
          </Text>
        </View>
        <View style={styles.dealPriceBox}>
          <Text style={styles.dealPrice}>{formatCurrency(dealProduct.price)}</Text>
          <ChevronRight color="#0f172a" size={18} strokeWidth={2.6} />
        </View>
      </Pressable>

      <QuickBuyPanel
        products={quickBuyProducts}
        styles={styles}
        onAdd={addToCart}
        onOpen={setSelectedProduct}
      />

      <ProductShelf
        title="Lo mas pedido en tu zona"
        subtitle="Productos con mas salida cerca de ti"
        products={topSellingProducts}
        onAdd={addToCart}
        onOpen={setSelectedProduct}
      />

      <ProductShelf
        title="Ofertas por tiempo"
        subtitle="Precios destacados para decidir rapido"
        products={offerProducts}
        onAdd={addToCart}
        onOpen={setSelectedProduct}
      />

      <ComboShelf
        combos={promoCombos}
        products={catalogProducts}
        styles={styles}
        onAddCombo={addComboToCart}
      />

      <View style={styles.sortPanel}>
        <View style={styles.sortHeader}>
          <SlidersHorizontal color="#0f172a" size={18} strokeWidth={2.5} />
          <Text style={styles.sortTitle}>Ordenar catalogo</Text>
        </View>
        <FilterChipRow
          showIcon={false}
          contentContainerStyle={styles.sortRow}
          items={catalogSortOptions}
          selectedValue={catalogSort}
          onSelect={setCatalogSort}
        />
      </View>

      {featuredProducts.length > 0 ? (
        <View style={styles.featurePanel}>
          <View style={styles.featureHeader}>
            <View>
              <Text style={styles.eyebrow}>Destacados</Text>
              <Text style={styles.featureTitle}>Productos con mas salida</Text>
            </View>
            <Package color="#0f172a" size={20} />
          </View>
          {featuredProducts.map((product) => (
            <Pressable
              key={product.id}
              style={styles.featureLine}
              onPress={() => setSelectedProduct(product)}
            >
              <Text numberOfLines={1} style={styles.featureName}>
                {product.name}
              </Text>
              <Text style={styles.featurePrice}>{formatCurrency(product.price)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <ProductShelf
        title={personalizedProducts.length > 0 ? 'Recomendado segun tus compras' : 'Recomendados'}
        subtitle={personalizedProducts.length > 0 ? 'Basado en tu historial reciente' : selectedCategory === 'all' ? 'Selecciones para tu compra' : 'Segun la categoria elegida'}
        products={personalizedProducts.length > 0 ? personalizedProducts : categoryRecommendedProducts}
        onAdd={addToCart}
        onOpen={setSelectedProduct}
      />
    </>
  );
}

function ShoppingPathPanel({
  hasFavorites,
  hasLastOrder,
  styles,
}: {
  hasFavorites: boolean;
  hasLastOrder: boolean;
  styles: CustomerStyles;
}) {
  const firstStep = hasLastOrder
    ? 'Repite tu ultimo pedido'
    : hasFavorites
      ? 'Empieza por favoritos'
      : 'Elige productos';

  return (
    <View style={styles.shoppingPathPanel}>
      <View style={styles.shoppingPathHeader}>
        <View>
          <Text style={styles.eyebrow}>Compra guiada</Text>
          <Text style={styles.shoppingPathTitle}>Del carrito a la entrega en 3 pasos</Text>
        </View>
        <View style={styles.shoppingPathBadge}>
          <Text style={styles.shoppingPathBadgeText}>Rapido</Text>
        </View>
      </View>
      <View style={styles.shoppingPathSteps}>
        <ShoppingPathStep
          icon={<ShoppingCart color="#2563eb" size={16} strokeWidth={2.7} />}
          label="Arma"
          styles={styles}
          text={firstStep}
        />
        <ShoppingPathStep
          icon={<CreditCard color="#0f766e" size={16} strokeWidth={2.7} />}
          label="Paga"
          styles={styles}
          text="Efectivo, Yape o Plin"
        />
        <ShoppingPathStep
          icon={<Truck color="#b45309" size={16} strokeWidth={2.7} />}
          label="Recibe"
          styles={styles}
          text="Delivery o recojo"
        />
      </View>
    </View>
  );
}

function ShoppingPathStep({
  icon,
  label,
  styles,
  text,
}: {
  icon: ReactNode;
  label: string;
  styles: CustomerStyles;
  text: string;
}) {
  return (
    <View style={styles.shoppingPathStep}>
      <View style={styles.shoppingPathIcon}>{icon}</View>
      <View style={styles.shoppingPathCopy}>
        <Text style={styles.shoppingPathStepLabel}>{label}</Text>
        <Text numberOfLines={2} style={styles.shoppingPathStepText}>{text}</Text>
      </View>
    </View>
  );
}

function InfoTile({ icon, label, styles, value }: { icon: ReactNode; label: string; styles: CustomerStyles; value: string }) {
  return (
    <View style={styles.infoTile}>
      <View style={styles.infoIcon}>{icon}</View>
      <View style={styles.infoCopy}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text numberOfLines={2} style={styles.infoValue}>
          {value}
        </Text>
      </View>
    </View>
  );
}

function HomeActionPanel({
  favoriteCount,
  hasLastOrder,
  offerCount,
  onOpenOrders,
  onRepeatLastOrder,
  onShowOffers,
  styles,
}: {
  favoriteCount: number;
  hasLastOrder: boolean;
  offerCount: number;
  onOpenOrders: () => void;
  onRepeatLastOrder?: () => void;
  onShowOffers: () => void;
  styles: CustomerStyles;
}) {
  return (
    <View style={styles.homeActionPanel}>
      <Pressable
        style={[styles.homeActionItem, styles.homeActionItemPrimary]}
        onPress={onRepeatLastOrder ?? onOpenOrders}
      >
        <View style={styles.homeActionIconPrimary}>
          <RotateCcw color="#ffffff" size={17} strokeWidth={2.6} />
        </View>
        <View style={styles.homeActionCopy}>
          <Text style={[styles.homeActionLabel, styles.homeActionLabelPrimary]}>
            {hasLastOrder ? 'Comprar de nuevo' : 'Historial'}
          </Text>
          <Text style={[styles.homeActionMeta, styles.homeActionMetaPrimary]}>
            {hasLastOrder ? 'Repite tu ultimo pedido' : 'Consulta tus pedidos'}
          </Text>
        </View>
      </Pressable>

      <Pressable style={styles.homeActionItem} onPress={onShowOffers}>
        <View style={styles.homeActionIcon}>
          <Ticket color="#2563eb" size={17} strokeWidth={2.6} />
        </View>
        <View style={styles.homeActionCopy}>
          <Text style={styles.homeActionLabel}>Ofertas</Text>
          <Text style={styles.homeActionMeta}>{offerCount} destacadas</Text>
        </View>
      </Pressable>

      <View style={styles.homeActionItem}>
        <View style={styles.homeActionIcon}>
          <Heart color="#b42318" fill={favoriteCount > 0 ? '#b42318' : 'transparent'} size={17} strokeWidth={2.6} />
        </View>
        <View style={styles.homeActionCopy}>
          <Text style={styles.homeActionLabel}>Favoritos</Text>
          <Text style={styles.homeActionMeta}>{favoriteCount > 0 ? `${favoriteCount} guardados` : 'Guarda productos'}</Text>
        </View>
      </View>
    </View>
  );
}

function TodayHighlightsPanel({
  dealProduct,
  essentialProduct,
  offerProduct,
  onAdd,
  onOpen,
  styles,
}: {
  dealProduct?: Product;
  essentialProduct?: Product;
  offerProduct?: Product;
  onAdd: (product: Product) => void;
  onOpen: (product: Product) => void;
  styles: CustomerStyles;
}) {
  const seenProductIds = new Set<string>();
  const items = [
    { label: 'Recomendado', product: dealProduct },
    { label: 'Oferta activa', product: offerProduct },
    { label: 'Compra rapida', product: essentialProduct },
  ].filter((item): item is { label: string; product: Product } => {
    if (!item.product || seenProductIds.has(item.product.id)) {
      return false;
    }

    seenProductIds.add(item.product.id);
    return true;
  });

  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.todayHighlights}>
      <View style={styles.todayHighlightsHeader}>
        <View>
          <Text style={styles.eyebrow}>Para comprar ahora</Text>
          <Text style={styles.todayHighlightsTitle}>Atajos segun stock y demanda</Text>
        </View>
        <Sparkles color="#2563eb" size={19} strokeWidth={2.5} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.todayHighlightsRow}>
        {items.map(({ label, product }) => (
          <Pressable key={`highlight-${product.id}`} style={styles.todayHighlightCard} onPress={() => onOpen(product)}>
            <Image source={{ uri: product.imageUrl }} style={styles.todayHighlightImage as ImageStyle} />
            <View style={styles.todayHighlightCopy}>
              <Text style={styles.todayHighlightLabel}>{label}</Text>
              <Text numberOfLines={2} style={styles.todayHighlightName}>
                {product.name}
              </Text>
              <View style={styles.todayHighlightFooter}>
                <Text style={styles.todayHighlightPrice}>{formatCurrency(product.price)}</Text>
                <Pressable
                  disabled={product.stock <= 0}
                  style={[styles.todayHighlightAdd, product.stock <= 0 && styles.primaryButtonDisabled]}
                  onPress={(event) => {
                    event.stopPropagation();
                    onAdd(product);
                  }}
                >
                  <Plus color="#ffffff" size={15} strokeWidth={3} />
                </Pressable>
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function RecentOrdersPanel({
  orders,
  onOpenOrders,
  onRepeatOrder,
  styles,
}: {
  orders: SavedOrder[];
  onOpenOrders: () => void;
  onRepeatOrder: (order: SavedOrder) => void;
  styles: CustomerStyles;
}) {
  return (
    <View style={styles.recentPanel}>
      <View style={styles.recentHeader}>
        <View>
          <Text style={styles.eyebrow}>Compras recientes</Text>
          <Text style={styles.recentTitle}>Pide de nuevo mas rapido</Text>
        </View>
        <Pressable style={styles.recentHeaderButton} onPress={onOpenOrders}>
          <Text style={styles.recentHeaderButtonText}>Ver</Text>
        </Pressable>
      </View>

      {orders.map((order) => (
        <View key={order.id} style={styles.recentLine}>
          <View style={styles.recentLineIcon}>
            <ReceiptText color="#0f766e" size={16} />
          </View>
          <View style={styles.recentLineCopy}>
            <Text style={styles.recentOrderId}>{order.id}</Text>
            <Text numberOfLines={1} style={styles.recentOrderMeta}>
              {customerOrderStatusMeta[order.status].label} - {order.items.length} productos
            </Text>
          </View>
          <Pressable style={styles.repeatSmallButton} onPress={() => onRepeatOrder(order)}>
            <RotateCcw color="#0f172a" size={15} strokeWidth={2.6} />
            <Text style={styles.repeatSmallButtonText}>Comprar de nuevo</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function LoyaltyPanel({
  customerName,
  onOpenOrders,
  onRepeatLastOrder,
  stats,
  styles,
}: {
  customerName?: string;
  stats: CustomerBenefitStats;
  onOpenOrders: () => void;
  onRepeatLastOrder?: () => void;
  styles: CustomerStyles;
}) {
  const displayName = customerName?.trim() || 'Cliente Mayda';

  return (
    <View style={styles.loyaltyPanel}>
      <View style={styles.loyaltyHeader}>
        <View style={styles.loyaltyIcon}>
          <User color="#ffffff" size={20} strokeWidth={2.5} />
        </View>
        <View style={styles.loyaltyCopy}>
          <Text style={styles.eyebrow}>Fidelizacion</Text>
          <Text numberOfLines={1} style={styles.loyaltyTitle}>
            {displayName}
          </Text>
        </View>
        <View style={styles.loyaltyLevel}>
          <Text style={styles.loyaltyLevelText}>{stats.level}</Text>
        </View>
      </View>

      <View style={styles.loyaltyStats}>
        <View style={styles.loyaltyStat}>
          <Text style={styles.loyaltyStatValue}>{stats.orderCount}</Text>
          <Text style={styles.loyaltyStatLabel}>pedidos</Text>
        </View>
        <View style={styles.loyaltyStat}>
          <Text style={styles.loyaltyStatValue}>{formatCurrency(stats.totalSpent)}</Text>
          <Text style={styles.loyaltyStatLabel}>comprado</Text>
        </View>
      </View>

      <View>
        <View style={styles.loyaltyProgressTrack}>
          <View style={[styles.loyaltyProgressBar, { width: `${Math.round(stats.progress * 100)}%` }]} />
        </View>
        <Text style={styles.loyaltyHint}>
          {stats.remainingAmount > 0 ? `${formatCurrency(stats.remainingAmount)} para el siguiente nivel` : stats.nextBenefit}
        </Text>
      </View>

      <View style={styles.loyaltyActions}>
        <Pressable style={styles.loyaltySecondaryButton} onPress={onOpenOrders}>
          <ReceiptText color="#0f172a" size={15} strokeWidth={2.6} />
          <Text style={styles.loyaltySecondaryText}>Historial</Text>
        </Pressable>
        {onRepeatLastOrder ? (
          <Pressable style={styles.loyaltyPrimaryButton} onPress={onRepeatLastOrder}>
            <RotateCcw color="#ffffff" size={15} strokeWidth={2.6} />
            <Text style={styles.loyaltyPrimaryText}>Repetir ultimo</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function PromoBanner({ promotions, styles }: { promotions: PromotionSettings; styles: CustomerStyles }) {
  const scheduleText = getPromoScheduleText(promotions.offerSchedule);

  return (
    <View style={styles.promoBanner}>
      <View style={styles.promoBannerIcon}>
        <Sparkles color="#f59e0b" size={20} strokeWidth={2.6} />
      </View>
      <View style={styles.promoBannerCopy}>
        <Text style={styles.promoBannerTitle}>{promotions.bannerTitle}</Text>
        <Text style={styles.promoBannerText}>{promotions.bannerText}</Text>
        {scheduleText ? <Text style={styles.promoScheduleText}>{scheduleText}</Text> : null}
        {promotions.coupon.active ? (
          <Text style={styles.promoCouponText}>
            Cupon {promotions.coupon.code}: ahorra {formatCurrency(promotions.coupon.discountAmount)} desde{' '}
            {formatCurrency(promotions.coupon.minAmount)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function FavoriteProductsPanel({
  favoriteProducts,
  onAdd,
  onOpen,
  onToggleFavorite,
  styles,
}: {
  favoriteProducts: Product[];
  onAdd: (product: Product) => void;
  onOpen: (product: Product) => void;
  onToggleFavorite: (productId: string) => void;
  styles: CustomerStyles;
}) {
  if (favoriteProducts.length === 0) {
    return null;
  }

  return (
    <View style={styles.favoritePanel}>
      <View style={styles.favoriteHeader}>
        <View>
          <Text style={styles.eyebrow}>Favoritos</Text>
          <Text style={styles.favoriteTitle}>Tus productos guardados</Text>
        </View>
        <Heart color="#b42318" fill="#b42318" size={19} strokeWidth={2.6} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.favoriteRow}>
        {favoriteProducts.map((product) => (
          <Pressable key={`favorite-${product.id}`} style={styles.favoriteCard} onPress={() => onOpen(product)}>
            <Image source={{ uri: product.imageUrl }} style={styles.favoriteImage as ImageStyle} />
            <Text numberOfLines={2} style={styles.favoriteName}>
              {product.name}
            </Text>
            <Text style={styles.favoritePrice}>{formatCurrency(product.price)}</Text>
            <View style={styles.favoriteActions}>
              <Pressable style={styles.favoriteIconButton} onPress={() => onToggleFavorite(product.id)}>
                <Heart color="#b42318" fill="#b42318" size={14} strokeWidth={2.6} />
              </Pressable>
              <Pressable
                disabled={product.stock <= 0}
                style={[styles.favoriteAddButton, product.stock <= 0 && styles.primaryButtonDisabled]}
                onPress={(event) => {
                  event.stopPropagation();
                  onAdd(product);
                }}
              >
                <Plus color="#ffffff" size={14} strokeWidth={3} />
              </Pressable>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function QuickBuyPanel({
  onAdd,
  onOpen,
  products,
  styles,
}: {
  products: Product[];
  onAdd: (product: Product) => void;
  onOpen: (product: Product) => void;
  styles: CustomerStyles;
}) {
  if (products.length === 0) {
    return null;
  }

  return (
    <View style={styles.quickOrderPanel}>
      <View style={styles.quickOrderHeader}>
        <View>
          <Text style={styles.eyebrow}>Compra rapida</Text>
          <Text style={styles.quickOrderTitle}>Agrega lo esencial en un toque</Text>
        </View>
        <ShoppingCart color="#0f172a" size={20} strokeWidth={2.4} />
      </View>

      <View style={styles.quickOrderGrid}>
        {products.map((product) => (
          <Pressable key={`quick-${product.id}`} style={styles.quickOrderItem} onPress={() => onOpen(product)}>
            <Image source={{ uri: product.imageUrl }} style={styles.quickOrderImage as ImageStyle} />
            <View style={styles.quickOrderCopy}>
              <Text numberOfLines={1} style={styles.quickOrderName}>
                {product.name}
              </Text>
              <Text style={styles.quickOrderPrice}>{formatCurrency(product.price)}</Text>
            </View>
            <Pressable
              style={styles.quickOrderAdd}
              onPress={(event) => {
                event.stopPropagation();
                onAdd(product);
              }}
            >
              <Plus color="#ffffff" size={15} strokeWidth={3} />
            </Pressable>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ComboShelf({
  combos,
  onAddCombo,
  products,
  styles,
}: {
  combos: PromoCombo[];
  products: Product[];
  onAddCombo: (combo: PromoCombo) => void;
  styles: CustomerStyles;
}) {
  if (combos.length === 0) {
    return null;
  }

  return (
    <View style={styles.commercialShelf}>
      <View style={styles.commercialShelfHeader}>
        <View>
          <Text style={styles.eyebrow}>Combos familiares</Text>
          <Text style={styles.commercialShelfTitle}>Paquetes listos para la semana</Text>
        </View>
        <Package color="#0f172a" size={19} strokeWidth={2.4} />
      </View>

      {combos.map((combo) => {
        const comboProducts = combo.productIds
          .map((productId) => products.find((product) => product.id === productId))
          .filter((product): product is Product => Boolean(product));

        return (
          <View key={combo.id} style={styles.comboCard}>
            <View style={styles.comboCopy}>
              <Text style={styles.comboName}>{combo.name}</Text>
              <Text numberOfLines={1} style={styles.comboText}>
                {comboProducts.map((product) => product.name).join(' + ')}
              </Text>
            </View>
            <View style={styles.comboAction}>
              <Text style={styles.comboPrice}>{formatCurrency(combo.price)}</Text>
              <Pressable style={styles.comboButton} onPress={() => onAddCombo(combo)}>
                <Text style={styles.comboButtonText}>Agregar</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}
