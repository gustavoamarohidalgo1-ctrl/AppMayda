import type { ComponentType, Dispatch, SetStateAction } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ReceiptText } from 'lucide-react-native';

import type { CustomerStyles } from '../../styles/customerStyles';
import { SectionHeader } from '@appmayda/shared/components/ui';
import type { SavedOrder } from '@appmayda/shared/customer';
import type { SyncEvent } from '@appmayda/shared/sync';
import { OrderLookupPanel, SavedOrderCard } from '../../components/customer/OrderPanels';
import type { CustomerScreen } from './CustomerScreens';

type OrdersScreenComponents = {
  EmptyState: ComponentType<{
    actionLabel: string;
    onAction: () => void;
    text: string;
    title: string;
  }>;
  SyncCenterPanel: ComponentType<{
    events: SyncEvent[];
    isRetrying: boolean;
    onRetry: () => void;
    orders: SavedOrder[];
    subtitle?: string;
    title?: string;
  }>;
};

export type OrdersScreenProps = OrdersScreenComponents & {
  handleLookupOrder: () => void;
  isLookingUpOrder: boolean;
  isRetryingSync: boolean;
  lookupMessage: string;
  lookupOrderId: string;
  lookupPhone: string;
  repeatOrder: (order: SavedOrder, targetScreen?: CustomerScreen) => void;
  resendOrderToWhatsApp: (order: SavedOrder) => void;
  retryQueuedOrdersNow: () => void;
  savedOrders: SavedOrder[];
  setLookupMessage: Dispatch<SetStateAction<string>>;
  setLookupOrderId: Dispatch<SetStateAction<string>>;
  setLookupPhone: Dispatch<SetStateAction<string>>;
  setScreen: Dispatch<SetStateAction<CustomerScreen>>;
  styles: CustomerStyles;
  syncEvents: SyncEvent[];
  syncingOrderId: string | null;
  updateOrderStatus: (order: SavedOrder) => void;
};

export function OrdersScreen(props: OrdersScreenProps) {
  const {
    EmptyState,
    handleLookupOrder,
    isLookingUpOrder,
    isRetryingSync,
    lookupMessage,
    lookupOrderId,
    lookupPhone,
    repeatOrder,
    resendOrderToWhatsApp,
    retryQueuedOrdersNow,
    savedOrders,
    setLookupMessage,
    setLookupOrderId,
    setLookupPhone,
    setScreen,
    styles,
    SyncCenterPanel,
    syncEvents,
    syncingOrderId,
    updateOrderStatus,
  } = props;

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <SectionHeader
        title="Mis pedidos"
        caption={`${savedOrders.length} pedidos guardados`}
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
      />

      <OrderLookupPanel
        isLoading={isLookingUpOrder}
        lastOrder={savedOrders[0]}
        message={lookupMessage}
        orderId={lookupOrderId}
        phone={lookupPhone}
        styles={styles}
        onChangeOrderId={(value: string) => setLookupOrderId(value.toUpperCase())}
        onChangePhone={setLookupPhone}
        onUseLastOrder={() => {
          const lastOrder = savedOrders[0];

          if (!lastOrder) {
            return;
          }

          setLookupOrderId(lastOrder.id);
          setLookupPhone(lastOrder.customer.phone);
          setLookupMessage('Datos del ultimo pedido listos para consultar.');
        }}
        onSubmit={handleLookupOrder}
      />

      <SyncCenterPanel
        events={syncEvents}
        isRetrying={isRetryingSync}
        orders={savedOrders}
        subtitle="Pedidos del cliente, cola local y reintentos"
        onRetry={retryQueuedOrdersNow}
      />

      {savedOrders.length === 0 ? (
        <EmptyState
          title="Aun no hay pedidos"
          text="Cuando confirmes un pedido por WhatsApp, quedara guardado aqui."
          actionLabel="Ver catalogo"
          onAction={() => setScreen('catalog')}
        />
      ) : (
        <>
          <View style={styles.ordersHero}>
            <View style={styles.ordersHeroIcon}>
              <ReceiptText color="#ffffff" size={24} strokeWidth={2.4} />
            </View>
            <View style={styles.ordersHeroCopy}>
              <Text style={styles.ordersHeroTitle}>Seguimiento de pedidos</Text>
              <Text style={styles.ordersHeroText}>Actualiza el estado y repite compras frecuentes rapidamente.</Text>
            </View>
          </View>

          <View style={styles.ordersList}>
            {savedOrders.map((order) => (
              <SavedOrderCard
                key={order.id}
                isSyncing={syncingOrderId === order.id}
                order={order}
                styles={styles}
                onRefresh={() => updateOrderStatus(order)}
                onResend={() => resendOrderToWhatsApp(order)}
                onRepeat={() => repeatOrder(order)}
              />
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}
