import { type Dispatch, type SetStateAction } from 'react';
import { Alert } from 'react-native';

import {
  applySoldItemsToCatalog,
  createOrderId,
  createPaymentProofUploadKey,
  hasCheckoutErrors,
  initialCheckoutForm,
  loadSavedOrders,
  normalizeCheckoutProfile,
  persistPaymentProofImageLocally,
  saveOrderDraft,
  upsertCustomerAddress,
  validateCheckoutForm,
  type CartLine,
  type CartProductLine,
  type CheckoutForm,
  type CheckoutPricing,
  type CustomerAddress,
  type DeliveryMethod,
  type PaymentMethod,
  type Product,
  type SavedOrder,
  type SelectedPaymentProofImage,
} from '@appmayda/shared/customer';
import { loadSyncEvents, processOutboxQueue, writeJsonStorage, type SyncEvent } from '@appmayda/shared/sync';
import type { CustomerScreen } from '../../screens/customer/CustomerScreens';
import {
  CUSTOMER_ADDRESSES_STORAGE_KEY,
  CUSTOMER_PROFILE_STORAGE_KEY,
  type CustomerErrorContext,
} from './useCustomerBootstrap';

type UseCustomerCheckoutParams = {
  cartCount: number;
  cartItems: CartProductLine[];
  cartTotal: number;
  checkoutForm: CheckoutForm;
  checkoutPricing: CheckoutPricing;
  clearCouponCode: () => void;
  couponDiscount: number;
  deliveryMethod: DeliveryMethod;
  isOffline: boolean;
  lastOrder?: SavedOrder;
  openOrderInWhatsApp: (order: SavedOrder) => Promise<void>;
  orderTotal: number;
  paymentMethod: PaymentMethod;
  paymentOperationNumber: string;
  paymentProofImage: SelectedPaymentProofImage | null;
  recordCustomerError: (error: unknown, context: CustomerErrorContext) => Promise<void>;
  repeatOrder: (order: SavedOrder, targetScreen?: CustomerScreen) => void;
  savedCustomerAddresses: CustomerAddress[];
  savedCustomerProfile: CheckoutForm | null;
  savedOrders: SavedOrder[];
  setCart: Dispatch<SetStateAction<CartLine[]>>;
  setCatalogProducts: Dispatch<SetStateAction<Product[]>>;
  setCheckoutForm: Dispatch<SetStateAction<CheckoutForm>>;
  setDeliveryMethod: Dispatch<SetStateAction<DeliveryMethod>>;
  setLastOrderId: Dispatch<SetStateAction<string>>;
  setLastSubmittedOrder: Dispatch<SetStateAction<SavedOrder | null>>;
  setPaymentMethod: Dispatch<SetStateAction<PaymentMethod>>;
  setPaymentOperationNumber: Dispatch<SetStateAction<string>>;
  setPaymentProofImage: Dispatch<SetStateAction<SelectedPaymentProofImage | null>>;
  setSavedCustomerAddresses: Dispatch<SetStateAction<CustomerAddress[]>>;
  setSavedCustomerProfile: Dispatch<SetStateAction<CheckoutForm | null>>;
  setSavedOrders: Dispatch<SetStateAction<SavedOrder[]>>;
  setScreen: Dispatch<SetStateAction<CustomerScreen>>;
  setSyncEvents: Dispatch<SetStateAction<SyncEvent[]>>;
};

export function useCustomerCheckout({
  cartCount,
  cartItems,
  cartTotal,
  checkoutForm,
  checkoutPricing,
  clearCouponCode,
  couponDiscount,
  deliveryMethod,
  isOffline,
  lastOrder,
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
}: UseCustomerCheckoutParams) {
  const useSavedAddress = (address: CustomerAddress) => {
    setCheckoutForm((current) => ({
      ...current,
      address: address.address,
      addressReference: address.addressReference,
      deliveryZoneId: address.deliveryZoneId || current.deliveryZoneId,
      deliveryWindow: address.deliveryWindow || current.deliveryWindow,
    }));
    setDeliveryMethod('delivery');
    const nextAddresses = upsertCustomerAddress(savedCustomerAddresses, address);
    setSavedCustomerAddresses(nextAddresses);
    void writeJsonStorage(CUSTOMER_ADDRESSES_STORAGE_KEY, nextAddresses);
  };

  const persistCustomerProfile = async (profile: CheckoutForm) => {
    const nextProfile = {
      ...profile,
      deliveryZoneId: profile.deliveryZoneId || initialCheckoutForm.deliveryZoneId,
      deliveryWindow: profile.deliveryWindow.trim() || initialCheckoutForm.deliveryWindow,
      name: profile.name.trim(),
      phone: profile.phone.trim(),
      address: profile.address.trim(),
      addressReference: profile.addressReference.trim(),
      note: profile.note.trim(),
      paymentTiming: profile.paymentTiming || initialCheckoutForm.paymentTiming,
    };

    setSavedCustomerProfile(nextProfile);
    const nextAddresses = upsertCustomerAddress(savedCustomerAddresses, nextProfile);
    setSavedCustomerAddresses(nextAddresses);
    await Promise.all([
      writeJsonStorage(CUSTOMER_PROFILE_STORAGE_KEY, nextProfile),
      writeJsonStorage(CUSTOMER_ADDRESSES_STORAGE_KEY, nextAddresses),
    ]);
  };

  const useSavedProfile = () => {
    if (!savedCustomerProfile) {
      return;
    }

    setCheckoutForm(normalizeCheckoutProfile(savedCustomerProfile));
  };

  const handleConfirmOrder = async () => {
    const currentErrors = validateCheckoutForm(checkoutForm, deliveryMethod);

    if (cartItems.length === 0 || hasCheckoutErrors(currentErrors)) {
      Alert.alert('Datos incompletos', 'Revisa los campos marcados antes de enviar el pedido.');
      return;
    }

    const orderId = createOrderId();
    const normalizedPaymentOperationNumber = paymentOperationNumber.trim();
    const requiresDigitalPaymentProof = paymentMethod !== 'Efectivo' && checkoutForm.paymentTiming === 'now';
    const hasDuplicatedLocalOperationNumber = Boolean(
      normalizedPaymentOperationNumber &&
        paymentMethod !== 'Efectivo' &&
        savedOrders.some((order) =>
          order.paymentMethod === paymentMethod &&
          order.paymentOperationNumber?.trim() === normalizedPaymentOperationNumber
        ),
    );

    if (requiresDigitalPaymentProof && !normalizedPaymentOperationNumber && !paymentProofImage) {
      Alert.alert(
        'Comprobante pendiente',
        'Para Yape o Plin con pago ahora, registra el numero de operacion o adjunta una imagen.',
      );
      return;
    }

    if (hasDuplicatedLocalOperationNumber) {
      Alert.alert(
        'Numero ya usado',
        'Ese numero de operacion ya existe en otro pedido guardado para el mismo metodo de pago.',
      );
      return;
    }

    const persistedPaymentProofImage = paymentProofImage
      ? (() => {
          try {
            return persistPaymentProofImageLocally({
              ...paymentProofImage,
              orderId,
            });
          } catch {
            return {
              ...paymentProofImage,
              orderId,
            };
          }
        })()
      : null;
    const paymentProofImageUrl = persistedPaymentProofImage?.uri;

    const paymentProofSubmittedAt =
      normalizedPaymentOperationNumber || paymentProofImageUrl ? new Date().toISOString() : undefined;
    const paymentProofUploadKey = persistedPaymentProofImage ? createPaymentProofUploadKey(orderId) : undefined;
    const savedOrder: SavedOrder = {
      id: orderId,
      createdAt: new Date().toISOString(),
      customer: checkoutForm,
      couponCode: checkoutPricing.couponCode,
      deliveryMethod,
      deliveryFee: checkoutPricing.deliveryFee,
      discount: couponDiscount,
      paymentMethod,
      paymentOperationNumber: normalizedPaymentOperationNumber || undefined,
      paymentProofFileName: persistedPaymentProofImage?.fileName ?? undefined,
      paymentProofImageUrl,
      paymentProofLocalUri: persistedPaymentProofImage?.uri,
      paymentProofMimeType: persistedPaymentProofImage?.mimeType ?? undefined,
      paymentProofSubmittedAt,
      paymentProofUploadKey,
      paymentProofUploadStatus: persistedPaymentProofImage ? 'queued' : undefined,
      paymentStatus: 'pending',
      subtotal: cartTotal,
      status: 'pending',
      total: orderTotal,
      items: cartItems.map((item) => ({
        productId: item.productId,
        productName: item.product.name,
        quantity: item.quantity,
        price: item.product.price,
      })),
    };

    let confirmedOrder = savedOrder;

    try {
      confirmedOrder = await saveOrderDraft(savedOrder, { queueWhenOffline: isOffline });

      if (confirmedOrder.paymentProofLocalUri && !isOffline) {
        try {
          await processOutboxQueue(3);
          const [nextOrders, nextSyncEvents] = await Promise.all([
            loadSavedOrders(),
            loadSyncEvents(),
          ]);
          const syncedProofOrder = nextOrders.find((order) => order.id === confirmedOrder.id);

          if (syncedProofOrder) {
            confirmedOrder = syncedProofOrder;
          }

          setSyncEvents(nextSyncEvents);
        } catch (error) {
          await recordCustomerError(error, {
            action: 'payment_proof_post_order_sync_failed',
            entityId: orderId,
            entityType: 'order',
            metadata: {
              fileName: persistedPaymentProofImage?.fileName ?? '',
              mimeType: persistedPaymentProofImage?.mimeType ?? '',
            },
            severity: 'warning',
          });
        }
      }

      await persistCustomerProfile(checkoutForm);
      setSavedOrders((current) =>
        [confirmedOrder, ...current.filter((order) => order.id !== confirmedOrder.id)].slice(0, 30),
      );
      setCatalogProducts((current) => applySoldItemsToCatalog(current, confirmedOrder.items));
      setLastOrderId(confirmedOrder.id);
      setLastSubmittedOrder(confirmedOrder);
      setCart([]);
      setCheckoutForm(checkoutForm);
      clearCouponCode();
      setPaymentMethod('Efectivo');
      setPaymentOperationNumber('');
      setPaymentProofImage(null);
      setDeliveryMethod('delivery');
      setScreen('success');
    } catch (error) {
      await recordCustomerError(error, {
        action: 'customer_order_create_failed',
        entityId: orderId,
        entityType: 'order',
        metadata: {
          cartCount,
          deliveryMethod,
          orderTotal,
        },
      });
      const errorMessage = error instanceof Error ? error.message : '';
      Alert.alert(
        errorMessage.includes('duplicate_payment_operation_number')
          ? 'Numero de operacion duplicado'
          : 'No se pudo registrar el pedido',
        errorMessage.includes('duplicate_payment_operation_number')
          ? 'Ese numero ya fue registrado en otro pedido. Revisa el comprobante antes de continuar.'
          : 'No abrimos WhatsApp porque primero necesitamos confirmar stock y guardar el pedido.',
      );
      return;
    }

    try {
      await openOrderInWhatsApp(confirmedOrder);
    } catch (error) {
      await recordCustomerError(error, {
        action: 'whatsapp_open_after_order_failed',
        entityId: confirmedOrder.id,
        entityType: 'order',
        severity: 'warning',
      });
      Alert.alert(
        'Pedido registrado',
        'El pedido quedo guardado con su ID, pero no pudimos abrir WhatsApp. Escribe a la tienda manualmente si necesitas confirmarlo.',
      );
    }
  };

  const startFastCheckout = () => {
    setPaymentOperationNumber('');
    setPaymentProofImage(null);

    if (savedCustomerProfile) {
      setCheckoutForm(normalizeCheckoutProfile(savedCustomerProfile));
    } else if (lastOrder) {
      setCheckoutForm(normalizeCheckoutProfile(lastOrder.customer));
      setPaymentMethod(lastOrder.paymentMethod);
      setDeliveryMethod(lastOrder.deliveryMethod);
    }

    if (cartItems.length === 0 && lastOrder) {
      repeatOrder(lastOrder, 'checkout');
      return;
    }

    setScreen('checkout');
  };

  return {
    handleConfirmOrder,
    startFastCheckout,
    useSavedAddress,
    useSavedProfile,
  };
}
