import { useCallback, useEffect, useRef, useState } from 'react';

import { categories as fallbackCategories, products as fallbackProducts } from '@appmayda/shared/catalog';
import {
  AppErrorBoundary,
  type AppErrorBoundaryContext,
} from '@appmayda/shared/customer';
import { useCart } from '@appmayda/shared/customer';
import { useCheckoutFlow } from '@appmayda/shared/customer';
import { useNetworkStatus } from '@appmayda/shared/customer';
import { type SavedOrder } from '@appmayda/shared/customer';
import { createErrorBoundaryMetadata } from '@appmayda/shared/customer';
import { recordAppErrorEvent } from '@appmayda/shared/customer';
import {
  type PromotionSettings,
} from '@appmayda/shared/customer';
import { SuccessScreen } from './src/screens/SuccessScreen';
import { CartScreen } from './src/screens/customer/CartScreen';
import { CatalogContainer } from './src/containers/customer/CatalogContainer';
import { CheckoutContainer } from './src/containers/customer/CheckoutContainer';
import { OrdersScreen } from './src/screens/customer/OrdersScreen';
import { type CustomerScreen } from './src/screens/customer/CustomerScreens';
import type {
  Product,
} from '@appmayda/shared/customer';
import { formatCurrency } from '@appmayda/shared/customer';
import {
  type CustomerAddress,
  type OrderItemSnapshot,
} from '@appmayda/shared/customer';
import type { SyncEvent } from '@appmayda/shared/sync';
import { useCustomerBootstrap } from './src/hooks/customer/useCustomerBootstrap';
import { useCustomerCatalog } from './src/hooks/customer/useCustomerCatalog';
import { useCustomerCartActions } from './src/hooks/customer/useCustomerCartActions';
import { useCustomerCheckout } from './src/hooks/customer/useCustomerCheckout';
import { useCustomerOrders } from './src/hooks/customer/useCustomerOrders';
import { useCustomerScreenProps } from './src/hooks/customer/useCustomerScreenProps';
import { CustomerAppShell } from './src/components/customer/CustomerAppShell';
import { CustomerProductModal } from './src/components/customer/CustomerProductModal';
import {
  type CatalogSort,
} from './src/constants/customerOptions';

export type { CustomerStyles } from './src/styles/customerStyles';

type Screen = CustomerScreen;

const recordCustomerBoundaryError = async (error: Error, context: AppErrorBoundaryContext) => {
  await recordAppErrorEvent({
    action: 'customer_error_boundary_caught',
    appSurface: context.appSurface,
    error,
    metadata: createErrorBoundaryMetadata(context),
    screen: context.screen,
    severity: 'fatal',
  });
};

function CustomerAppContent() {
  const { isOffline } = useNetworkStatus();
  const [screen, setScreen] = useState<Screen>('catalog');
  const [catalogCategories, setCatalogCategories] = useState(fallbackCategories);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(fallbackProducts);
  const [promotions, setPromotions] = useState<PromotionSettings | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [catalogSort, setCatalogSort] = useState<CatalogSort>('recommended');
  const [savedOrders, setSavedOrders] = useState<SavedOrder[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [savedCustomerAddresses, setSavedCustomerAddresses] = useState<CustomerAddress[]>([]);
  const [replacementRequestItems, setReplacementRequestItems] = useState<OrderItemSnapshot[]>([]);
  const {
    cartCount,
    cartItems,
    cartProductIds,
    favoriteProductIds,
    hydrateCartFromStorage,
    hydrateEmptyCart,
    isCartHydrated,
    setCart,
    setFavoriteProductIds,
  } = useCart(catalogProducts);
  const {
    appliedCouponCode,
    applyCouponCode,
    checkoutErrors,
    checkoutForm,
    checkoutPricing,
    checkoutReadinessItems,
    clearCouponCode,
    couponCode,
    couponMessage,
    deliveryMethod,
    paymentMethod,
    paymentOperationNumber,
    paymentProofImage,
    pickPaymentProofImage,
    savedCustomerProfile,
    selectPaymentMethod,
    setCheckoutForm,
    setCouponCode,
    setCouponMessage,
    setDeliveryMethod,
    setPaymentMethod,
    setPaymentOperationNumber,
    setPaymentProofImage,
    setSavedCustomerProfile,
    updateForm,
  } = useCheckoutFlow({ cartCount, cartItems, promotions });
  const [lastOrderId, setLastOrderId] = useState('');
  const [lastSubmittedOrder, setLastSubmittedOrder] = useState<SavedOrder | null>(null);
  const [catalogError, setCatalogError] = useState('');
  const [syncEvents, setSyncEvents] = useState<SyncEvent[]>([]);
  const customerErrorContextRef = useRef({ isOffline, paymentMethod, screen });

  useEffect(() => {
    customerErrorContextRef.current = { isOffline, paymentMethod, screen };
  }, [isOffline, paymentMethod, screen]);

  const recordCustomerError = useCallback(
    async (
      error: unknown,
      {
        action,
        entityId,
        entityType,
        metadata,
        severity = 'error',
      }: {
        action: string;
        entityId?: string;
        entityType?: string;
        metadata?: Record<string, string | number | boolean | null>;
        severity?: 'error' | 'fatal' | 'warning';
      },
    ) => {
      const errorContext = customerErrorContextRef.current;

      await recordAppErrorEvent({
        action,
        appSurface: 'customer',
        entityId,
        entityType,
        error,
        metadata: {
          isOffline: errorContext.isOffline,
          paymentMethod: errorContext.paymentMethod,
          screen: errorContext.screen,
          ...metadata,
        },
        screen: errorContext.screen,
        severity,
      }).catch(() => undefined);
    },
    [],
  );
  const { storeStatus } = useCustomerBootstrap({
    hydrateCartFromStorage,
    hydrateEmptyCart,
    recordCustomerError,
    setCatalogCategories,
    setCatalogError,
    setCatalogProducts,
    setCheckoutForm,
    setPromotions,
    setSavedCustomerAddresses,
    setSavedCustomerProfile,
    setSavedOrders,
    setSyncEvents,
  });

  const {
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
  } = useCustomerCatalog({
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
  });

  const cartTotal = checkoutPricing.subtotal;
  const couponDiscount = checkoutPricing.discount;
  const deliveryFee = checkoutPricing.deliveryFee;
  const orderTotal = checkoutPricing.total;

  const {
    addComboToCart,
    addToCart,
    buyNow,
    changeQuantity,
    toggleFavoriteProduct,
  } = useCustomerCartActions({
    catalogProducts,
    setCart,
    setFavoriteProductIds,
    setScreen,
    setSelectedProduct,
  });

  const {
    handleLookupOrder,
    isLookingUpOrder,
    isRetryingSync,
    lookupMessage,
    lookupOrderId,
    lookupPhone,
    openOrderInWhatsApp,
    repeatOrder,
    resendOrderToWhatsApp,
    retryQueuedOrdersNow,
    setLookupMessage,
    setLookupOrderId,
    setLookupPhone,
    syncingOrderId,
    updateOrderStatus,
  } = useCustomerOrders({
    catalogProducts,
    isOffline,
    recordCustomerError,
    setCart,
    setReplacementRequestItems,
    setSavedOrders,
    setScreen,
    setSyncEvents,
  });

  const {
    handleConfirmOrder,
    startFastCheckout,
    useSavedAddress,
    useSavedProfile,
  } = useCustomerCheckout({
    cartCount,
    cartItems,
    cartTotal,
    checkoutForm,
    checkoutPricing,
    clearCouponCode,
    couponDiscount,
    deliveryMethod,
    isOffline,
    lastOrder: customerBenefitStats.lastOrder,
    openOrderInWhatsApp,
    orderTotal,
    paymentMethod,
    paymentOperationNumber,
    paymentProofImage,
    recordCustomerError,
    repeatOrder,
    savedCustomerAddresses,
    savedCustomerProfile,
    savedOrders,
    setCart,
    setCatalogProducts,
    setCheckoutForm,
    setDeliveryMethod,
    setLastOrderId,
    setLastSubmittedOrder,
    setPaymentMethod,
    setPaymentOperationNumber,
    setPaymentProofImage,
    setSavedCustomerAddresses,
    setSavedCustomerProfile,
    setSavedOrders,
    setScreen,
    setSyncEvents,
  });

  const {
    cartScreenProps,
    catalogScreenProps,
    checkoutScreenProps,
    ordersScreenProps,
  } = useCustomerScreenProps({
    addComboToCart,
    addToCart,
    appliedCouponCode,
    applyCouponCode,
    cartCount,
    cartItems,
    cartRecommendations,
    cartTotal,
    catalogCategories,
    catalogError,
    catalogProducts,
    catalogSort,
    changeQuantity,
    checkoutErrors,
    checkoutForm,
    checkoutReadinessItems,
    clearCouponCode,
    couponCode,
    couponDiscount,
    couponMessage,
    customerAddresses,
    customerBenefitStats,
    deliveryFee,
    deliveryMethod,
    favoriteProducts,
    featuredProducts,
    handleConfirmOrder,
    handleLookupOrder,
    isCartHydrated,
    isLookingUpOrder,
    isRetryingSync,
    lookupMessage,
    lookupOrderId,
    lookupPhone,
    offerProducts,
    orderTotal,
    paymentMethod,
    paymentOperationNumber,
    paymentProofImage,
    personalizedProducts,
    pickPaymentProofImage,
    promoCombos,
    promotions,
    quickBuyProducts,
    repeatOrder,
    replacementSuggestions,
    resendOrderToWhatsApp,
    retryQueuedOrdersNow,
    savedCustomerProfile,
    savedOrders,
    searchTerm,
    selectPaymentMethod,
    selectedCategory,
    setCatalogSort,
    setCouponCode,
    setCouponMessage,
    setDeliveryMethod,
    setLookupMessage,
    setLookupOrderId,
    setLookupPhone,
    setPaymentOperationNumber,
    setPaymentProofImage,
    setReplacementRequestItems,
    setScreen,
    setSearchTerm,
    setSelectedCategory,
    setSelectedProduct,
    startFastCheckout,
    storeStatus,
    syncEvents,
    syncingOrderId,
    toggleFavoriteProduct,
    topSellingProducts,
    updateForm,
    updateOrderStatus,
    useSavedAddress,
    useSavedProfile,
  });

  const renderCatalog = () => <CatalogContainer {...catalogScreenProps} />;

  const renderCart = () => <CartScreen {...cartScreenProps} />;

  const renderOrders = () => <OrdersScreen {...ordersScreenProps} />;

  const renderCheckout = () => <CheckoutContainer {...checkoutScreenProps} />;

  const renderSuccess = () => (
    <SuccessScreen
      lastOrderId={lastOrderId}
      order={lastSubmittedOrder}
      onStartNextOrder={() => setScreen('catalog')}
    />
  );

  return (
    <CustomerAppShell
      cartCount={cartCount}
      cartDockTotal={formatCurrency(Math.max(0, cartTotal - couponDiscount))}
      isOffline={isOffline}
      onNavigate={setScreen}
      screen={screen}
      storeStatus={storeStatus}
      renderers={{
        cart: renderCart,
        catalog: renderCatalog,
        checkout: renderCheckout,
        orders: renderOrders,
        success: renderSuccess,
      }}
      modal={
        <CustomerProductModal
          categoryName={selectedProductCategoryName}
          favoriteProductIds={favoriteProductIds}
          product={selectedProduct}
          relatedProducts={selectedProductAlternatives}
          onAdd={(product) => {
            addToCart(product);
            setSelectedProduct(null);
          }}
          onBuyNow={buyNow}
          onClose={() => setSelectedProduct(null)}
          onOpenRelated={setSelectedProduct}
          onToggleFavorite={toggleFavoriteProduct}
        />
      }
    />
  );
}

export default function App() {
  return (
    <AppErrorBoundary
      appSurface="customer"
      fallbackMessage="Ya registramos el error. Intenta cargar la tienda otra vez."
      fallbackTitle="La tienda necesita recargarse"
      screen="customer-root"
      onError={recordCustomerBoundaryError}
    >
      <CustomerAppContent />
    </AppErrorBoundary>
  );
}
