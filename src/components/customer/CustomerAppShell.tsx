import type { ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronRight, ReceiptText, ShoppingCart, Store } from 'lucide-react-native';
import { Pressable, SafeAreaView, Text, View } from 'react-native';

import { BUSINESS_NAME, DELIVERY_PROMISE, OfflineNotice } from '@appmayda/shared/customer';
import { CustomerScreens, type CustomerScreen } from '../../screens/customer/CustomerScreens';
import { customerStyles as styles } from '../../styles/customerStyles';

type CustomerScreenRenderers = Record<CustomerScreen, () => ReactNode>;

type CustomerShellStoreStatus = {
  detail: string;
  isOpen: boolean;
};

export function CustomerAppShell({
  cartCount,
  cartDockTotal,
  isOffline,
  modal,
  onNavigate,
  renderers,
  screen,
  storeStatus,
}: {
  cartCount: number;
  cartDockTotal: string;
  isOffline: boolean;
  modal?: ReactNode;
  onNavigate: (screen: CustomerScreen) => void;
  renderers: CustomerScreenRenderers;
  screen: CustomerScreen;
  storeStatus: CustomerShellStoreStatus;
}) {
  const showBack = screen === 'checkout' || screen === 'success';
  const showPersistentNavigation = screen !== 'checkout' && screen !== 'success';
  const subtitle = storeStatus.isOpen
    ? `${storeStatus.detail} \u00b7 ${DELIVERY_PROMISE}`
    : storeStatus.detail;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.appShell}>
        <View style={styles.topBar}>
          {showBack ? (
            <Pressable
              style={styles.iconButton}
              onPress={() => onNavigate(screen === 'checkout' ? 'cart' : 'catalog')}
            >
              <ArrowLeft color="#0f172a" size={21} strokeWidth={2.4} />
            </Pressable>
          ) : (
            <View style={styles.logoMark}>
              <Store color="#ffffff" size={21} strokeWidth={2.4} />
            </View>
          )}

          <View style={styles.topBarCopy}>
            <Text style={styles.storeName}>{BUSINESS_NAME}</Text>
            <Text style={styles.storeSubtitle}>{subtitle}</Text>
          </View>

          <Pressable style={styles.cartPill} onPress={() => onNavigate('cart')}>
            <ShoppingCart color="#0f172a" size={20} strokeWidth={2.4} />
            {cartCount > 0 ? (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <View style={styles.content}>
          {isOffline && screen === 'catalog' ? <OfflineNotice /> : null}
          <CustomerScreens screen={screen} renderers={renderers} />
        </View>

        {showPersistentNavigation ? (
          <>
            {cartCount > 0 && screen === 'catalog' ? (
              <Pressable style={styles.cartDock} onPress={() => onNavigate('cart')}>
                <View>
                  <Text style={styles.cartDockLabel}>{cartCount} productos agregados</Text>
                  <Text style={styles.cartDockTotal}>{cartDockTotal}</Text>
                </View>
                <View style={styles.cartDockAction}>
                  <Text style={styles.cartDockActionText}>Ver pedido</Text>
                  <ChevronRight color="#ffffff" size={18} strokeWidth={2.6} />
                </View>
              </Pressable>
            ) : null}

            <View style={styles.tabBar}>
              <Pressable
                testID="tab-catalog"
                style={[styles.tabButton, screen === 'catalog' && styles.tabButtonActive]}
                onPress={() => onNavigate('catalog')}
              >
                <Store color={screen === 'catalog' ? '#ffffff' : '#64748b'} size={17} />
                <Text style={[styles.tabText, screen === 'catalog' && styles.tabTextActive]}>Catalogo</Text>
              </Pressable>
              <Pressable
                testID="tab-cart"
                style={[styles.tabButton, screen === 'cart' && styles.tabButtonActive]}
                onPress={() => onNavigate('cart')}
              >
                <ShoppingCart color={screen === 'cart' ? '#ffffff' : '#64748b'} size={17} />
                <Text style={[styles.tabText, screen === 'cart' && styles.tabTextActive]}>Carrito</Text>
              </Pressable>
              <Pressable
                testID="tab-orders"
                style={[styles.tabButton, screen === 'orders' && styles.tabButtonActive]}
                onPress={() => onNavigate('orders')}
              >
                <ReceiptText color={screen === 'orders' ? '#ffffff' : '#64748b'} size={17} />
                <Text style={[styles.tabText, screen === 'orders' && styles.tabTextActive]}>Pedidos</Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </View>

      {modal}
    </SafeAreaView>
  );
}
