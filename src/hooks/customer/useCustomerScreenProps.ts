import { CartItemRow, InlineNotice, ProductCard, formatCurrency } from '@appmayda/shared/customer';
import { BUSINESS_NAME, DELIVERY_PROMISE } from '@appmayda/shared/customer';
import { SyncCenterPanel } from '@appmayda/shared/sync';
import type { CatalogContainerProps } from '../../containers/customer/CatalogContainer';
import type { CheckoutContainerProps } from '../../containers/customer/CheckoutContainer';
import type { CartScreenProps } from '../../screens/customer/CartScreen';
import type { OrdersScreenProps } from '../../screens/customer/OrdersScreen';
import {
  CatalogSkeleton,
  CheckoutSection,
  CheckoutSteps,
  EmptyState,
  FormField,
  OrderSummary,
  PhoneValidationHint,
  StoreTimingNotice,
} from '../../components/customer/CustomerBaseComponents';
import {
  catalogSortOptions,
  deliveryWindows,
  paymentMethods,
  paymentTimingOptions,
} from '../../constants/customerOptions';
import { customerStyles as styles } from '../../styles/customerStyles';

type CatalogScreenInjectedByHook =
  | 'BUSINESS_NAME'
  | 'CatalogSkeleton'
  | 'DELIVERY_PROMISE'
  | 'EmptyState'
  | 'InlineNotice'
  | 'ProductCard'
  | 'catalogSortOptions'
  | 'formatCurrency'
  | 'styles';

type CartScreenInjectedByHook =
  | 'CartItemRow'
  | 'EmptyState'
  | 'OrderSummary'
  | 'StoreTimingNotice'
  | 'styles';

type OrdersScreenInjectedByHook =
  | 'EmptyState'
  | 'SyncCenterPanel'
  | 'styles';

type CheckoutScreenInjectedByHook =
  | 'CheckoutSection'
  | 'CheckoutSteps'
  | 'FormField'
  | 'OrderSummary'
  | 'PhoneValidationHint'
  | 'StoreTimingNotice'
  | 'deliveryWindows'
  | 'formatCurrency'
  | 'paymentMethods'
  | 'paymentTimingOptions'
  | 'styles';

type UseCustomerScreenPropsInput =
  Omit<CatalogContainerProps, CatalogScreenInjectedByHook> &
  Omit<CartScreenProps, CartScreenInjectedByHook> &
  Omit<OrdersScreenProps, OrdersScreenInjectedByHook> &
  Omit<CheckoutContainerProps, CheckoutScreenInjectedByHook>;

export function useCustomerScreenProps(input: UseCustomerScreenPropsInput) {
  const catalogScreenProps = {
    addComboToCart: input.addComboToCart,
    addToCart: input.addToCart,
    BUSINESS_NAME,
    cartCount: input.cartCount,
    catalogCategories: input.catalogCategories,
    catalogError: input.catalogError,
    catalogProducts: input.catalogProducts,
    CatalogSkeleton,
    catalogSort: input.catalogSort,
    catalogSortOptions,
    customerBenefitStats: input.customerBenefitStats,
    DELIVERY_PROMISE,
    EmptyState,
    favoriteProducts: input.favoriteProducts,
    featuredProducts: input.featuredProducts,
    formatCurrency,
    InlineNotice,
    isCartHydrated: input.isCartHydrated,
    offerProducts: input.offerProducts,
    personalizedProducts: input.personalizedProducts,
    ProductCard,
    promoCombos: input.promoCombos,
    promotions: input.promotions,
    quickBuyProducts: input.quickBuyProducts,
    repeatOrder: input.repeatOrder,
    savedCustomerProfile: input.savedCustomerProfile,
    savedOrders: input.savedOrders,
    searchTerm: input.searchTerm,
    selectedCategory: input.selectedCategory,
    setCatalogSort: input.setCatalogSort,
    setScreen: input.setScreen,
    setSearchTerm: input.setSearchTerm,
    setSelectedCategory: input.setSelectedCategory,
    setSelectedProduct: input.setSelectedProduct,
    storeStatus: input.storeStatus,
    styles,
    toggleFavoriteProduct: input.toggleFavoriteProduct,
    topSellingProducts: input.topSellingProducts,
  } satisfies CatalogContainerProps;

  const cartScreenProps = {
    addToCart: input.addToCart,
    appliedCouponCode: input.appliedCouponCode,
    applyCouponCode: input.applyCouponCode,
    cartCount: input.cartCount,
    CartItemRow,
    cartItems: input.cartItems,
    cartRecommendations: input.cartRecommendations,
    cartTotal: input.cartTotal,
    changeQuantity: input.changeQuantity,
    checkoutForm: input.checkoutForm,
    clearCouponCode: input.clearCouponCode,
    couponCode: input.couponCode,
    couponDiscount: input.couponDiscount,
    couponMessage: input.couponMessage,
    customerBenefitStats: input.customerBenefitStats,
    EmptyState,
    OrderSummary,
    promotions: input.promotions,
    repeatOrder: input.repeatOrder,
    replacementSuggestions: input.replacementSuggestions,
    savedCustomerProfile: input.savedCustomerProfile,
    setCouponCode: input.setCouponCode,
    setCouponMessage: input.setCouponMessage,
    setReplacementRequestItems: input.setReplacementRequestItems,
    setScreen: input.setScreen,
    setSelectedProduct: input.setSelectedProduct,
    startFastCheckout: input.startFastCheckout,
    storeStatus: input.storeStatus,
    StoreTimingNotice,
    styles,
    updateForm: input.updateForm,
  } satisfies CartScreenProps;

  const ordersScreenProps = {
    EmptyState,
    handleLookupOrder: input.handleLookupOrder,
    isLookingUpOrder: input.isLookingUpOrder,
    isRetryingSync: input.isRetryingSync,
    lookupMessage: input.lookupMessage,
    lookupOrderId: input.lookupOrderId,
    lookupPhone: input.lookupPhone,
    repeatOrder: input.repeatOrder,
    resendOrderToWhatsApp: input.resendOrderToWhatsApp,
    retryQueuedOrdersNow: input.retryQueuedOrdersNow,
    savedOrders: input.savedOrders,
    setLookupMessage: input.setLookupMessage,
    setLookupOrderId: input.setLookupOrderId,
    setLookupPhone: input.setLookupPhone,
    setScreen: input.setScreen,
    styles,
    SyncCenterPanel,
    syncEvents: input.syncEvents,
    syncingOrderId: input.syncingOrderId,
    updateOrderStatus: input.updateOrderStatus,
  } satisfies OrdersScreenProps;

  const checkoutScreenProps = {
    appliedCouponCode: input.appliedCouponCode,
    applyCouponCode: input.applyCouponCode,
    cartCount: input.cartCount,
    cartItems: input.cartItems,
    cartTotal: input.cartTotal,
    checkoutErrors: input.checkoutErrors,
    checkoutForm: input.checkoutForm,
    checkoutReadinessItems: input.checkoutReadinessItems,
    CheckoutSection,
    CheckoutSteps,
    clearCouponCode: input.clearCouponCode,
    couponCode: input.couponCode,
    couponDiscount: input.couponDiscount,
    couponMessage: input.couponMessage,
    customerAddresses: input.customerAddresses,
    deliveryFee: input.deliveryFee,
    deliveryMethod: input.deliveryMethod,
    deliveryWindows,
    formatCurrency,
    FormField,
    handleConfirmOrder: input.handleConfirmOrder,
    OrderSummary,
    orderTotal: input.orderTotal,
    paymentMethod: input.paymentMethod,
    paymentMethods,
    paymentOperationNumber: input.paymentOperationNumber,
    paymentProofImage: input.paymentProofImage,
    paymentTimingOptions,
    PhoneValidationHint,
    pickPaymentProofImage: input.pickPaymentProofImage,
    promotions: input.promotions,
    savedCustomerProfile: input.savedCustomerProfile,
    selectPaymentMethod: input.selectPaymentMethod,
    setCouponCode: input.setCouponCode,
    setCouponMessage: input.setCouponMessage,
    setDeliveryMethod: input.setDeliveryMethod,
    setPaymentOperationNumber: input.setPaymentOperationNumber,
    setPaymentProofImage: input.setPaymentProofImage,
    setScreen: input.setScreen,
    storeStatus: input.storeStatus,
    StoreTimingNotice,
    styles,
    updateForm: input.updateForm,
    useSavedAddress: input.useSavedAddress,
    useSavedProfile: input.useSavedProfile,
  } satisfies CheckoutContainerProps;

  return {
    cartScreenProps,
    catalogScreenProps,
    checkoutScreenProps,
    ordersScreenProps,
  };
}
