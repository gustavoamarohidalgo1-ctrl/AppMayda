import type { ComponentType, Dispatch, SetStateAction } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronRight, ShoppingBag } from 'lucide-react-native';

import type { CustomerBenefitStats } from '../../hooks/customer/useCustomerCatalog';
import type { CustomerStyles } from '../../styles/customerStyles';
import { CouponBox } from '@appmayda/shared/customer';
import { SectionHeader } from '@appmayda/shared/components/ui';
import type { SavedOrder } from '@appmayda/shared/customer';
import type { PromotionSettings } from '@appmayda/shared/customer';
import type { CartProductLine } from '@appmayda/shared/customer';
import type { OrderItemSnapshot, ReplacementSuggestion } from '@appmayda/shared/customer';
import type { CheckoutForm, DeliveryMethod, Product } from '@appmayda/shared/customer';
import {
  DeliveryCostPreviewPanel,
  FastCheckoutPanel,
  ReplacementSuggestionsPanel,
  SmartUpsellPanel,
} from '../../components/customer/CartPanels';
import type { CustomerScreen } from './CustomerScreens';

type UpdateCheckoutForm = <Key extends keyof CheckoutForm>(field: Key, value: CheckoutForm[Key]) => void;

type CartScreenComponents = {
  CartItemRow: ComponentType<{
    item: CartProductLine;
    onDecrease: () => void;
    onIncrease: () => void;
    onRemove: () => void;
  }>;
  EmptyState: ComponentType<{
    actionLabel: string;
    onAction: () => void;
    text: string;
    title: string;
  }>;
  OrderSummary: ComponentType<{
    cartItems: CartProductLine[];
    compact: boolean;
    deliveryFee?: number;
    deliveryMethod?: DeliveryMethod;
    discount?: number;
    subtotal?: number;
    total: number;
  }>;
  StoreTimingNotice: ComponentType<{ detail: string; hint: string }>;
};

export type CartScreenProps = CartScreenComponents & {
  addToCart: (product: Product) => void;
  appliedCouponCode: string;
  applyCouponCode: () => void;
  cartCount: number;
  cartItems: CartProductLine[];
  cartRecommendations: Product[];
  cartTotal: number;
  changeQuantity: (productId: string, quantity: number) => void;
  checkoutForm: CheckoutForm;
  clearCouponCode: () => void;
  couponCode: string;
  couponDiscount: number;
  couponMessage: string;
  customerBenefitStats: CustomerBenefitStats;
  promotions: PromotionSettings | null;
  repeatOrder: (order: SavedOrder, targetScreen?: CustomerScreen) => void;
  replacementSuggestions: ReplacementSuggestion[];
  savedCustomerProfile: CheckoutForm | null;
  setCouponCode: Dispatch<SetStateAction<string>>;
  setCouponMessage: Dispatch<SetStateAction<string>>;
  setReplacementRequestItems: Dispatch<SetStateAction<OrderItemSnapshot[]>>;
  setScreen: Dispatch<SetStateAction<CustomerScreen>>;
  setSelectedProduct: Dispatch<SetStateAction<Product | null>>;
  startFastCheckout: () => void;
  storeStatus: { detail: string; hint: string; isOpen: boolean; label: string };
  styles: CustomerStyles;
  updateForm: UpdateCheckoutForm;
};

export function CartScreen(props: CartScreenProps) {
  const {
    addToCart,
    appliedCouponCode,
    applyCouponCode,
    cartCount,
    CartItemRow,
    cartItems,
    cartRecommendations,
    cartTotal,
    changeQuantity,
    checkoutForm,
    clearCouponCode,
    couponCode,
    couponDiscount,
    couponMessage,
    customerBenefitStats,
    EmptyState,
    OrderSummary,
    promotions,
    repeatOrder,
    replacementSuggestions,
    savedCustomerProfile,
    setCouponCode,
    setCouponMessage,
    setReplacementRequestItems,
    setScreen,
    setSelectedProduct,
    startFastCheckout,
    storeStatus,
    StoreTimingNotice,
    styles,
    updateForm,
  } = props;

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <SectionHeader
        title="Carrito"
        caption={`${cartCount} productos seleccionados`}
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
      />

      {cartItems.length === 0 ? (
        <>
          <EmptyState
            title="Tu carrito esta vacio"
            text="Agrega productos del catalogo para preparar un pedido."
            actionLabel="Ir al catalogo"
            onAction={() => setScreen('catalog')}
          />

          {replacementSuggestions.length > 0 ? (
            <ReplacementSuggestionsPanel
              suggestions={replacementSuggestions}
              styles={styles}
              onAdd={(product) => addToCart(product)}
              onDismiss={() => setReplacementRequestItems([])}
              onOpen={setSelectedProduct}
            />
          ) : null}
        </>
      ) : (
        <>
          <View style={styles.cartHero}>
            <View style={styles.cartHeroIcon}>
              <ShoppingBag color="#ffffff" size={24} strokeWidth={2.4} />
            </View>
            <View style={styles.cartHeroCopy}>
              <Text style={styles.cartHeroTitle}>Pedido en curso</Text>
              <Text style={styles.cartHeroText}>Revisa cantidades antes de confirmar por WhatsApp.</Text>
            </View>
          </View>

          {!storeStatus.isOpen ? (
            <StoreTimingNotice detail={storeStatus.detail} hint={storeStatus.hint} />
          ) : null}

          <View style={styles.cartList}>
            {cartItems.map((item) => (
              <CartItemRow
                key={item.productId}
                item={item}
                onDecrease={() => changeQuantity(item.productId, item.quantity - 1)}
                onIncrease={() => changeQuantity(item.productId, item.quantity + 1)}
                onRemove={() => changeQuantity(item.productId, 0)}
              />
            ))}
          </View>

          {cartRecommendations.length > 0 ? (
            <SmartUpsellPanel
              products={cartRecommendations}
              styles={styles}
              onAdd={addToCart}
              onOpen={setSelectedProduct}
            />
          ) : null}

          {replacementSuggestions.length > 0 ? (
            <ReplacementSuggestionsPanel
              suggestions={replacementSuggestions}
              styles={styles}
              onAdd={(product) => addToCart(product)}
              onDismiss={() => setReplacementRequestItems([])}
              onOpen={setSelectedProduct}
            />
          ) : null}

          <CouponBox
            appliedCode={appliedCouponCode}
            code={couponCode}
            discount={couponDiscount}
            message={couponMessage}
            promotions={promotions}
            subtotal={cartTotal}
            onApply={applyCouponCode}
            onChangeCode={(value: string) => {
              setCouponCode(value);
              setCouponMessage('');
            }}
            onClear={clearCouponCode}
          />

          <OrderSummary
            cartItems={cartItems}
            total={Math.max(0, cartTotal - couponDiscount)}
            compact={false}
            discount={couponDiscount}
            subtotal={cartTotal}
          />

          <DeliveryCostPreviewPanel
            selectedZoneId={checkoutForm.deliveryZoneId}
            styles={styles}
            subtotal={cartTotal - couponDiscount}
            onSelectZone={(zoneId: string) => updateForm('deliveryZoneId', zoneId)}
          />

          {savedCustomerProfile || customerBenefitStats.lastOrder ? (
            <FastCheckoutPanel
              hasProfile={Boolean(savedCustomerProfile)}
              hasLastOrder={Boolean(customerBenefitStats.lastOrder)}
              styles={styles}
              onFastCheckout={startFastCheckout}
              onRepeatLastOrder={
                customerBenefitStats.lastOrder
                  ? () => repeatOrder(customerBenefitStats.lastOrder as SavedOrder)
                  : undefined
              }
            />
          ) : null}

          <Pressable testID="cart-continue-button" style={styles.primaryButton} onPress={startFastCheckout}>
            <Text style={styles.primaryButtonText}>Continuar pedido</Text>
            <ChevronRight color="#ffffff" size={19} strokeWidth={2.6} />
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}
