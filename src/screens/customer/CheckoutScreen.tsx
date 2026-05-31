import type { ComponentProps, ComponentType, Dispatch, ReactNode, SetStateAction } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowLeft,
  CreditCard,
  Home,
  MapPin,
  MessageCircle,
  Phone,
  ReceiptText,
  Truck,
  User,
} from 'lucide-react-native';

import type { CustomerStyles } from '../../styles/customerStyles';
import { CouponBox } from '@appmayda/shared/customer';
import { DeliverySelector } from '@appmayda/shared/customer';
import { PaymentProofBox } from '@appmayda/shared/customer';
import { SectionHeader } from '@appmayda/shared/components/ui';
import type { CheckoutReadinessItem, SelectedPaymentProofImage } from '@appmayda/shared/customer';
import type { PromotionSettings } from '@appmayda/shared/customer';
import type { CartProductLine } from '@appmayda/shared/customer';
import type { CustomerAddress } from '@appmayda/shared/customer';
import type { CheckoutForm, DeliveryMethod, PaymentMethod, PaymentTiming } from '@appmayda/shared/customer';
import {
  AddressBookPanel,
  CheckoutAssurancePanel,
  CheckoutFocusPanel,
  CheckoutHeroPanel,
  CheckoutNextStepsPanel,
  CheckoutReadinessPanel,
  SavedProfilePanel,
  WhatsAppReviewPanel,
} from '../../components/customer/CheckoutPanels';
import type { CustomerScreen } from './CustomerScreens';

type UpdateCheckoutForm = <Key extends keyof CheckoutForm>(field: Key, value: CheckoutForm[Key]) => void;
type CheckoutErrors = Partial<Record<keyof CheckoutForm, string>>;
type PaymentTimingOption = { description: string; label: string; value: PaymentTiming };

type CheckoutScreenComponents = {
  CheckoutSection: ComponentType<{
    caption: string;
    children: ReactNode;
    icon: ReactNode;
    title: string;
  }>;
  CheckoutSteps: ComponentType<Record<string, never>>;
  FormField: ComponentType<ComponentProps<typeof TextInput> & {
    error?: string;
    icon: ReactNode;
    label: string;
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
  PhoneValidationHint: ComponentType<{ value: string }>;
  StoreTimingNotice: ComponentType<{ detail: string; hint: string }>;
};

export type CheckoutScreenProps = CheckoutScreenComponents & {
  appliedCouponCode: string;
  applyCouponCode: () => void;
  canPlaceOrder: boolean;
  cartCount: number;
  cartItems: CartProductLine[];
  cartTotal: number;
  checkoutErrors: CheckoutErrors;
  checkoutForm: CheckoutForm;
  checkoutReadinessItems: CheckoutReadinessItem[];
  checkoutReadyCount: number;
  clearCouponCode: () => void;
  couponCode: string;
  couponDiscount: number;
  couponMessage: string;
  customerAddresses: CustomerAddress[];
  deliveryFee: number;
  deliveryMethod: DeliveryMethod;
  deliveryWindows: string[];
  handleConfirmOrder: () => void;
  orderTotal: number;
  paymentMethod: PaymentMethod;
  paymentMethods: PaymentMethod[];
  paymentOperationNumber: string;
  paymentProofImage: SelectedPaymentProofImage | null;
  paymentTimingOptions: PaymentTimingOption[];
  pickPaymentProofImage: () => Promise<void>;
  promotions: PromotionSettings | null;
  savedCustomerProfile: CheckoutForm | null;
  selectPaymentMethod: (method: PaymentMethod) => void;
  setCouponCode: Dispatch<SetStateAction<string>>;
  setCouponMessage: Dispatch<SetStateAction<string>>;
  setDeliveryMethod: Dispatch<SetStateAction<DeliveryMethod>>;
  setPaymentOperationNumber: Dispatch<SetStateAction<string>>;
  setPaymentProofImage: Dispatch<SetStateAction<SelectedPaymentProofImage | null>>;
  setScreen: Dispatch<SetStateAction<CustomerScreen>>;
  storeStatus: { detail: string; hint: string; isOpen: boolean; label: string };
  styles: CustomerStyles;
  updateForm: UpdateCheckoutForm;
  useSavedAddress: (address: CustomerAddress) => void;
  useSavedProfile: () => void;
};

export function CheckoutScreen(props: CheckoutScreenProps) {
  const {
    appliedCouponCode,
    applyCouponCode,
    canPlaceOrder,
    cartCount,
    cartItems,
    cartTotal,
    checkoutErrors,
    checkoutForm,
    checkoutReadinessItems,
    checkoutReadyCount,
    CheckoutSection,
    CheckoutSteps,
    clearCouponCode,
    couponCode,
    couponDiscount,
    couponMessage,
    customerAddresses,
    deliveryFee,
    deliveryMethod,
    deliveryWindows,
    FormField,
    handleConfirmOrder,
    OrderSummary,
    orderTotal,
    paymentMethod,
    paymentMethods,
    paymentOperationNumber,
    paymentProofImage,
    paymentTimingOptions,
    PhoneValidationHint,
    pickPaymentProofImage,
    promotions,
    savedCustomerProfile,
    selectPaymentMethod,
    setCouponCode,
    setCouponMessage,
    setDeliveryMethod,
    setPaymentOperationNumber,
    setPaymentProofImage,
    setScreen,
    storeStatus,
    StoreTimingNotice,
    styles,
    updateForm,
    useSavedAddress,
    useSavedProfile,
  } = props;

  return (
    <KeyboardAvoidingView
      behavior={Platform.select({ ios: 'padding', android: undefined })}
      style={styles.keyboardArea}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SectionHeader
          title="Checkout"
          caption="Confirma entrega, pago y contacto"
          containerStyle={styles.sectionHeader}
          titleStyle={styles.sectionTitle}
          captionStyle={styles.sectionCaption}
        />

        <CheckoutHeroPanel
          deliveryFee={deliveryFee}
          deliveryMethod={deliveryMethod}
          itemCount={cartCount}
          readyCount={checkoutReadyCount}
          storeDetail={storeStatus.detail}
          styles={styles}
          total={orderTotal}
          totalSteps={checkoutReadinessItems.length}
        />

        <CheckoutFocusPanel items={checkoutReadinessItems} styles={styles} />

        <CheckoutSteps />

        {!storeStatus.isOpen ? (
          <StoreTimingNotice detail={storeStatus.detail} hint={storeStatus.hint} />
        ) : null}

        <CheckoutReadinessPanel items={checkoutReadinessItems} styles={styles} total={orderTotal} />

        <CheckoutAssurancePanel
          deliveryMethod={deliveryMethod}
          paymentMethod={paymentMethod}
          storeDetail={storeStatus.detail}
          styles={styles}
        />

        <CheckoutSection
          caption="Primero define como recibira el cliente su pedido."
          icon={<Truck color="#0f766e" size={19} strokeWidth={2.5} />}
          title="Entrega"
        >
          <DeliverySelector
            cartSubtotal={cartTotal}
            couponDiscount={couponDiscount}
            deliveryMethod={deliveryMethod}
            deliveryWindows={deliveryWindows}
            errors={checkoutErrors}
            form={checkoutForm}
            onChangeDeliveryMethod={setDeliveryMethod}
            onUpdateForm={updateForm}
          />
        </CheckoutSection>

        <CheckoutSection
          caption="Usa datos guardados o completa la informacion para coordinar sin friccion."
          icon={<User color="#2563eb" size={19} strokeWidth={2.5} />}
          title="Cliente"
        >
          {savedCustomerProfile ? (
            <SavedProfilePanel profile={savedCustomerProfile} styles={styles} onUseProfile={useSavedProfile} />
          ) : null}

          <AddressBookPanel addresses={customerAddresses} styles={styles} onUseAddress={useSavedAddress} />

          <View style={styles.formPanel}>
            <FormField
              icon={<User color="#64748b" size={18} />}
              label="Cliente"
              error={checkoutErrors.name}
              placeholder="Nombre completo"
              testID="checkout-name-input"
              value={checkoutForm.name}
              onChangeText={(value: string) => updateForm('name', value)}
            />
            <FormField
              icon={<Phone color="#64748b" size={18} />}
              label="Telefono"
              error={checkoutErrors.phone}
              keyboardType="phone-pad"
              placeholder="Telefono"
              testID="checkout-phone-input"
              value={checkoutForm.phone}
              onChangeText={(value: string) => updateForm('phone', value)}
            />
            <PhoneValidationHint value={checkoutForm.phone} />
            <FormField
              icon={<MapPin color="#64748b" size={18} />}
              label={deliveryMethod === 'delivery' ? 'Direccion' : 'Referencia'}
              error={checkoutErrors.address}
              placeholder={deliveryMethod === 'delivery' ? 'Direccion o referencia' : 'Referencia opcional'}
              testID="checkout-address-input"
              value={checkoutForm.address}
              onChangeText={(value: string) => updateForm('address', value)}
            />
            <FormField
              icon={<MapPin color="#64748b" size={18} />}
              label="Referencia exacta"
              error={checkoutErrors.addressReference}
              placeholder={deliveryMethod === 'delivery' ? 'Ej. porton azul, piso 2' : 'Ej. paso a las 6 p.m.'}
              testID="checkout-address-reference-input"
              value={checkoutForm.addressReference}
              onChangeText={(value: string) => updateForm('addressReference', value)}
            />
            <FormField
              multiline
              icon={<Home color="#64748b" size={18} />}
              label="Nota"
              error={checkoutErrors.note}
              placeholder="Nota opcional"
              value={checkoutForm.note}
              onChangeText={(value: string) => updateForm('note', value)}
            />
          </View>
        </CheckoutSection>

        <CheckoutSection
          caption="El cliente sabra si paga ahora o al recibir."
          icon={<CreditCard color="#0f766e" size={19} strokeWidth={2.5} />}
          title="Pago y cupon"
        >
          <Text style={styles.fieldLabel}>Metodo de pago</Text>
          <View style={styles.paymentRow}>
            {paymentMethods.map((method) => {
              const isActive = paymentMethod === method;

              return (
                <Pressable
                  key={method}
                  testID={`checkout-payment-method-${method.toLowerCase()}`}
                  onPress={() => selectPaymentMethod(method)}
                  style={[styles.paymentOption, isActive && styles.paymentOptionActive]}
                >
                  <CreditCard color={isActive ? '#ffffff' : '#475569'} size={17} />
                  <Text style={[styles.paymentText, isActive && styles.paymentTextActive]}>{method}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>Cierre del pago</Text>
          <View style={styles.paymentTimingRow}>
            {paymentTimingOptions.map((option) => {
              const isActive = checkoutForm.paymentTiming === option.value;

              return (
                <Pressable
                  key={option.value}
                  testID={`checkout-payment-timing-${option.value}`}
                  style={[styles.paymentTimingOption, isActive && styles.paymentTimingOptionActive]}
                  onPress={() => updateForm('paymentTiming', option.value)}
                >
                  <Text style={[styles.paymentTimingLabel, isActive && styles.paymentTimingLabelActive]}>
                    {option.label}
                  </Text>
                  <Text style={[styles.paymentTimingDescription, isActive && styles.paymentTimingDescriptionActive]}>
                    {option.description}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {paymentMethod !== 'Efectivo' ? (
            <PaymentProofBox
              operationNumber={paymentOperationNumber}
              paymentMethod={paymentMethod}
              paymentProofImage={paymentProofImage}
              uploadStatus={paymentProofImage || paymentOperationNumber.trim() ? 'pending' : undefined}
              onChangeOperationNumber={setPaymentOperationNumber}
              onPickPaymentProofImage={pickPaymentProofImage}
              onRemovePaymentProofImage={() => setPaymentProofImage(null)}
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
        </CheckoutSection>

        <CheckoutSection
          caption="Revisa el mensaje que se enviara para evitar ida y vuelta."
          icon={<ReceiptText color="#2563eb" size={19} strokeWidth={2.5} />}
          title="Revision final"
        >
          <OrderSummary
            cartItems={cartItems}
            compact
            deliveryMethod={deliveryMethod}
            discount={couponDiscount}
            deliveryFee={deliveryFee}
            subtotal={cartTotal}
            total={orderTotal}
          />

          <WhatsAppReviewPanel
            customerName={checkoutForm.name}
            deliveryMethod={deliveryMethod}
            deliveryWindow={checkoutForm.deliveryWindow}
            paymentMethod={paymentMethod}
            paymentTiming={checkoutForm.paymentTiming}
            styles={styles}
            total={orderTotal}
            itemCount={cartCount}
          />

          <CheckoutNextStepsPanel deliveryMethod={deliveryMethod} styles={styles} />

          <Pressable
            disabled={!canPlaceOrder}
            testID="checkout-submit-button"
            style={[styles.primaryButton, styles.checkoutSubmitButton, !canPlaceOrder && styles.primaryButtonDisabled]}
            onPress={handleConfirmOrder}
          >
            <MessageCircle color="#ffffff" size={19} strokeWidth={2.6} />
            <Text style={styles.primaryButtonText}>
              {canPlaceOrder ? 'Enviar pedido por WhatsApp' : 'Completa los datos'}
            </Text>
          </Pressable>
        </CheckoutSection>

        <Pressable style={styles.ghostButton} onPress={() => setScreen('cart')}>
          <ArrowLeft color="#334155" size={17} />
          <Text style={styles.ghostButtonText}>Volver al carrito</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
