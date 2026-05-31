import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert, Linking } from 'react-native';

import {
  BUSINESS_NAME,
  buildRepeatOrderLines,
  buildReplacementSuggestions,
  buildWhatsAppUrl,
  createMessageItemsFromOrder,
  createOrderMessage,
  flushQueuedOrders,
  loadSavedOrders,
  lookupCustomerOrderStatus,
  mergeCartLinesWithStock,
  syncSavedOrderStatus,
  type CartLine,
  type OrderItemSnapshot,
  type Product,
  type SavedOrder,
} from '@appmayda/shared/customer';
import { loadSyncEvents, processOutboxQueue, retryFailedOutboxEntriesNow, type SyncEvent } from '@appmayda/shared/sync';
import type { CustomerScreen } from '../../screens/customer/CustomerScreens';
import type { CustomerErrorContext } from './useCustomerBootstrap';

type UseCustomerOrdersParams = {
  catalogProducts: Product[];
  isOffline: boolean;
  recordCustomerError: (error: unknown, context: CustomerErrorContext) => Promise<void>;
  setCart: Dispatch<SetStateAction<CartLine[]>>;
  setReplacementRequestItems: Dispatch<SetStateAction<OrderItemSnapshot[]>>;
  setSavedOrders: Dispatch<SetStateAction<SavedOrder[]>>;
  setScreen: Dispatch<SetStateAction<CustomerScreen>>;
  setSyncEvents: Dispatch<SetStateAction<SyncEvent[]>>;
};

export function useCustomerOrders({
  catalogProducts,
  isOffline,
  recordCustomerError,
  setCart,
  setReplacementRequestItems,
  setSavedOrders,
  setScreen,
  setSyncEvents,
}: UseCustomerOrdersParams) {
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [lookupOrderId, setLookupOrderId] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupMessage, setLookupMessage] = useState('');
  const [isLookingUpOrder, setIsLookingUpOrder] = useState(false);

  useEffect(() => {
    if (isOffline) {
      return;
    }

    flushQueuedOrders()
      .then((nextOrders) => {
        if (nextOrders.length > 0) {
          setSavedOrders(nextOrders);
        }
        return processOutboxQueue();
      })
      .then(() => {
        return loadSyncEvents();
      })
      .then(setSyncEvents)
      .catch((error) =>
        recordCustomerError(error, {
          action: 'background_sync_failed',
          severity: 'warning',
        }),
      );
  }, [isOffline, recordCustomerError, setSavedOrders, setSyncEvents]);

  const retryQueuedOrdersNow = async () => {
    if (isRetryingSync) {
      return;
    }

    setIsRetryingSync(true);

    try {
      await flushQueuedOrders();
      await retryFailedOutboxEntriesNow();
      const outboxResult = await processOutboxQueue();
      const nextOrders = await loadSavedOrders();
      setSavedOrders(nextOrders);
      setSyncEvents(await loadSyncEvents());

      const pendingOrderCount = nextOrders.filter((order) =>
        order.syncStatus === 'queued' || order.syncStatus === 'syncing' || order.syncStatus === 'failed',
      ).length;
      const pendingOutboxCount =
        outboxResult.summary.conflictCount +
        outboxResult.summary.failedCount +
        outboxResult.summary.queuedCount +
        outboxResult.summary.syncingCount;
      const pendingCount = pendingOrderCount + pendingOutboxCount;

      Alert.alert(
        pendingCount > 0 ? 'Sincronizacion pendiente' : 'Sincronizacion lista',
        pendingCount > 0
          ? `${pendingCount} accion${pendingCount === 1 ? '' : 'es'} aun necesita reintento.`
          : 'No quedan pedidos pendientes por sincronizar.',
      );
    } catch (error) {
      await recordCustomerError(error, {
        action: 'manual_sync_retry_failed',
        severity: 'warning',
      });
      setSyncEvents(await loadSyncEvents());
      Alert.alert('No se pudo reintentar', error instanceof Error ? error.message : 'Revisa la conexion e intenta nuevamente.');
    } finally {
      setIsRetryingSync(false);
    }
  };

  const openOrderInWhatsApp = async (order: SavedOrder) => {
    const message = createOrderMessage({
      orderId: order.id,
      businessName: BUSINESS_NAME,
      items: createMessageItemsFromOrder(order, catalogProducts),
      form: order.customer,
      deliveryMethod: order.deliveryMethod,
      deliveryFee: order.deliveryFee ?? 0,
      discount: order.discount ?? 0,
      paymentMethod: order.paymentMethod,
      paymentOperationNumber: order.paymentOperationNumber,
      paymentProofImageUrl: order.paymentProofImageUrl,
      subtotal: order.subtotal,
      total: order.total,
    });

    await Linking.openURL(buildWhatsAppUrl(message));
  };

  const resendOrderToWhatsApp = async (order: SavedOrder) => {
    try {
      await openOrderInWhatsApp(order);
    } catch (error) {
      await recordCustomerError(error, {
        action: 'whatsapp_resend_failed',
        entityId: order.id,
        entityType: 'order',
        severity: 'warning',
      });
      Alert.alert('No se pudo abrir WhatsApp', 'Revisa que WhatsApp este instalado o intenta nuevamente.');
    }
  };

  const updateOrderStatus = async (order: SavedOrder) => {
    setSyncingOrderId(order.id);

    try {
      const nextOrder = await syncSavedOrderStatus(order);
      setSavedOrders((current) =>
        current.map((savedOrder) => (savedOrder.id === nextOrder.id ? nextOrder : savedOrder)),
      );
    } catch (error) {
      await recordCustomerError(error, {
        action: 'customer_order_status_sync_failed',
        entityId: order.id,
        entityType: 'order',
        severity: 'warning',
      });
      Alert.alert(
        'No se pudo actualizar',
        'Verifica tu conexion o que el pedido exista con el mismo telefono.',
      );
    } finally {
      setSyncingOrderId(null);
    }
  };

  const handleLookupOrder = async () => {
    const normalizedOrderId = lookupOrderId.trim().toUpperCase();
    const normalizedPhone = lookupPhone.trim();

    if (!normalizedOrderId || !normalizedPhone) {
      setLookupMessage('Ingresa el ID del pedido y el telefono usado en la compra.');
      return;
    }

    if (isOffline) {
      setLookupMessage('Necesitas conexion para consultar pedidos guardados en tienda.');
      return;
    }

    setIsLookingUpOrder(true);
    setLookupMessage('');

    try {
      const foundOrder = await lookupCustomerOrderStatus(normalizedOrderId, normalizedPhone);

      setSavedOrders((current) => [foundOrder, ...current.filter((order) => order.id !== foundOrder.id)].slice(0, 30));
      setLookupOrderId('');
      setLookupPhone('');
      setLookupMessage(`Pedido ${foundOrder.id} agregado a tu historial.`);
    } catch (error) {
      await recordCustomerError(error, {
        action: 'customer_order_lookup_failed',
        entityId: normalizedOrderId,
        entityType: 'order',
        metadata: {
          phoneDigits: normalizedPhone.replace(/\D/g, '').length,
        },
        severity: 'warning',
      });
      setLookupMessage('No encontramos ese pedido con ese telefono. Revisa los datos e intenta otra vez.');
    } finally {
      setIsLookingUpOrder(false);
    }
  };

  const repeatOrder = (order: SavedOrder, targetScreen: CustomerScreen = 'cart') => {
    const repeatResult = buildRepeatOrderLines(order, catalogProducts);
    const nextLines = repeatResult.lines;
    setReplacementRequestItems(repeatResult.unavailableItems);

    if (nextLines.length === 0) {
      const hasReplacements = buildReplacementSuggestions(repeatResult.unavailableItems, catalogProducts).length > 0;

      Alert.alert(
        hasReplacements ? 'Productos sin stock' : 'Pedido no disponible',
        hasReplacements
          ? 'Los productos originales no estan disponibles. Te mostramos alternativas para armarlo de nuevo.'
          : 'Los productos de este pedido ya no estan disponibles en catalogo.',
      );
      setScreen(hasReplacements ? 'cart' : 'orders');
      return;
    }

    setCart((current) => mergeCartLinesWithStock(current, nextLines, catalogProducts));

    if (repeatResult.unavailableItems.length > 0) {
      Alert.alert(
        'Pedido agregado parcialmente',
        'Agregamos lo disponible y dejamos sugerencias para reemplazar lo que no tiene stock.',
      );
    } else if (repeatResult.cappedItems.length > 0) {
      Alert.alert('Stock ajustado', 'Algunos productos se agregaron con la cantidad maxima disponible.');
    }

    setScreen(repeatResult.unavailableItems.length > 0 ? 'cart' : targetScreen);
  };

  return {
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
  };
}
