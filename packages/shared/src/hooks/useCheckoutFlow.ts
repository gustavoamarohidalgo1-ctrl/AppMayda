import * as ImagePicker from 'expo-image-picker';
import { useMemo, useState } from 'react';
import { Alert } from 'react-native';

import { PICKUP_LABEL } from '../config/business';
import type { PromotionSettings } from '../services/promotionService';
import { initialCheckoutForm } from '../state/checkoutState';
import type { CheckoutForm, DeliveryMethod, PaymentMethod, PaymentTiming } from '../types/shop';
import { getPhoneValidationState, hasCheckoutErrors, validateCheckoutForm } from '../utils/checkout';
import { formatCurrency } from '../utils/currency';
import type { CartProductLine } from '../utils/customerCatalog';
import { calculateCheckoutPricing, getAppliedCoupon, normalizeCouponCode } from '../utils/pricing';
import type { PaymentProofImageInput } from '../services/paymentProofService';

export type CheckoutReadinessItem = { detail: string; label: string; ready: boolean };
export type SelectedPaymentProofImage = Omit<PaymentProofImageInput, 'orderId'>;

const paymentTimingLabels: Record<PaymentTiming, string> = {
  now: 'Pagar ahora',
  onDelivery: 'Pagar al recibir',
};

export const useCheckoutFlow = ({
  cartCount,
  cartItems,
  promotions,
}: {
  cartCount: number;
  cartItems: CartProductLine[];
  promotions: PromotionSettings | null;
}) => {
  const [checkoutForm, setCheckoutForm] = useState<CheckoutForm>(initialCheckoutForm);
  const [savedCustomerProfile, setSavedCustomerProfile] = useState<CheckoutForm | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [paymentOperationNumber, setPaymentOperationNumber] = useState('');
  const [paymentProofImage, setPaymentProofImage] = useState<SelectedPaymentProofImage | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');

  const activeCoupon = promotions?.coupon.active ? promotions.coupon : null;
  const checkoutPricing = useMemo(
    () =>
      calculateCheckoutPricing({
        appliedCouponCode,
        coupon: activeCoupon,
        deliveryMethod,
        deliveryZoneId: checkoutForm.deliveryZoneId,
        lines: cartItems,
      }),
    [activeCoupon, appliedCouponCode, cartItems, checkoutForm.deliveryZoneId, deliveryMethod],
  );
  const checkoutErrors = useMemo(() => {
    return validateCheckoutForm(checkoutForm, deliveryMethod);
  }, [checkoutForm, deliveryMethod]);
  const canPlaceOrder = cartItems.length > 0 && !hasCheckoutErrors(checkoutErrors);
  const checkoutReadinessItems = useMemo<CheckoutReadinessItem[]>(
    () => [
      {
        detail: `${cartCount} productos`,
        label: 'Pedido',
        ready: cartItems.length > 0,
      },
      {
        detail: checkoutErrors.name || checkoutErrors.phone || 'Cliente listo',
        label: 'Contacto',
        ready: !checkoutErrors.name && !checkoutErrors.phone,
      },
      {
        detail:
          deliveryMethod === 'pickup'
            ? PICKUP_LABEL
            : checkoutErrors.deliveryZoneId || checkoutErrors.address || 'Delivery validado',
        label: 'Entrega',
        ready:
          deliveryMethod === 'pickup' ||
          (!checkoutErrors.deliveryZoneId && !checkoutErrors.address),
      },
      {
        detail: `${paymentMethod} · ${paymentTimingLabels[checkoutForm.paymentTiming]}`,
        label: 'Pago',
        ready: true,
      },
    ],
    [
      cartCount,
      cartItems.length,
      checkoutErrors.address,
      checkoutErrors.deliveryZoneId,
      checkoutErrors.name,
      checkoutErrors.phone,
      checkoutForm.paymentTiming,
      deliveryMethod,
      paymentMethod,
    ],
  );

  const updateForm = <Field extends keyof CheckoutForm>(field: Field, value: CheckoutForm[Field]) => {
    setCheckoutForm((current) => ({ ...current, [field]: value }));
  };

  const selectPaymentMethod = (method: PaymentMethod) => {
    setPaymentMethod(method);

    if (method === 'Efectivo') {
      setPaymentOperationNumber('');
      setPaymentProofImage(null);
    }
  };

  const pickPaymentProofImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a tus imagenes para adjuntar el comprobante.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (result.canceled || !result.assets[0]?.uri) {
      return;
    }

    const asset = result.assets[0];

    setPaymentProofImage({
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      uri: asset.uri,
    });
  };

  const applyCouponCode = () => {
    const normalizedCode = normalizeCouponCode(couponCode);

    if (!activeCoupon) {
      setAppliedCouponCode('');
      setCouponMessage('No hay cupon activo en este momento.');
      return;
    }

    if (!normalizedCode) {
      setAppliedCouponCode('');
      setCouponMessage('Ingresa el codigo del cupon.');
      return;
    }

    if (!getAppliedCoupon(activeCoupon, normalizedCode)) {
      setAppliedCouponCode('');
      setCouponMessage('Cupon no reconocido.');
      return;
    }

    if (checkoutPricing.subtotal < activeCoupon.minAmount) {
      setAppliedCouponCode('');
      setCouponMessage(`Este cupon aplica desde ${formatCurrency(activeCoupon.minAmount)}.`);
      return;
    }

    setAppliedCouponCode(normalizedCode);
    setCouponCode(normalizedCode);
    const appliedPricing = calculateCheckoutPricing({
      appliedCouponCode: normalizedCode,
      coupon: activeCoupon,
      deliveryMethod,
      deliveryZoneId: checkoutForm.deliveryZoneId,
      lines: cartItems,
    });
    setCouponMessage(`Cupon aplicado: ${formatCurrency(appliedPricing.discount)} de descuento.`);
  };

  const clearCouponCode = () => {
    setAppliedCouponCode('');
    setCouponCode('');
    setCouponMessage('');
  };

  return {
    appliedCouponCode,
    canPlaceOrder,
    checkoutErrors,
    checkoutForm,
    checkoutPricing,
    checkoutReadinessItems,
    checkoutReadyCount: checkoutReadinessItems.filter((item) => item.ready).length,
    clearCouponCode,
    couponCode,
    couponMessage,
    deliveryMethod,
    getPhoneValidationState,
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
    applyCouponCode,
  };
};
