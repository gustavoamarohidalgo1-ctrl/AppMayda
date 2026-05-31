import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  MessageCircle,
  Phone,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  WifiOff,
} from 'lucide-react-native';
import { Pressable, Text, TextInput, View } from 'react-native';

import type { CustomerStyles } from '../../styles/customerStyles';
import {
  formatCurrency,
  paymentStatusLabels,
  type OrderStatus,
  type SavedOrder,
} from '@appmayda/shared/customer';
import { customerOrderStatusMeta, customerPaymentStatusTone } from '../../utils/customerOrderMeta';

const formatOrderDate = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${day}/${month} ${hour}:${minutes}`;
};

function CustomerOrderProgress({ status, styles }: { status: OrderStatus; styles: CustomerStyles }) {
  if (status === 'cancelled') {
    return (
      <View style={styles.customerCancelledBox}>
        <AlertCircle color="#b42318" size={16} />
        <Text style={styles.customerCancelledText}>Este pedido fue cancelado.</Text>
      </View>
    );
  }

  const steps: Array<{ key: Exclude<OrderStatus, 'cancelled'>; label: string }> = [
    { key: 'pending', label: 'Recibido' },
    { key: 'confirmed', label: 'Confirmado' },
    { key: 'ready', label: 'Listo' },
    { key: 'delivered', label: 'Entregado' },
  ];
  const currentIndex = steps.findIndex((step) => step.key === status);

  return (
    <View style={styles.customerProgress}>
      {steps.map((step, index) => {
        const isActive = index <= currentIndex;

        return (
          <View key={step.key} style={styles.customerProgressStep}>
            <View style={[styles.customerProgressDot, isActive && styles.customerProgressDotActive]}>
              {isActive ? (
                <CheckCircle2 color="#ffffff" size={14} strokeWidth={3} />
              ) : (
                <Text style={styles.customerProgressNumber}>{index + 1}</Text>
              )}
            </View>
            <Text style={[styles.customerProgressText, isActive && styles.customerProgressTextActive]}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function OrderLookupPanel({
  isLoading,
  lastOrder,
  message,
  onChangeOrderId,
  onChangePhone,
  onUseLastOrder,
  onSubmit,
  orderId,
  phone,
  styles,
}: {
  isLoading: boolean;
  lastOrder?: SavedOrder;
  message: string;
  onChangeOrderId: (value: string) => void;
  onChangePhone: (value: string) => void;
  onUseLastOrder: () => void;
  onSubmit: () => void;
  orderId: string;
  phone: string;
  styles: CustomerStyles;
}) {
  return (
    <View style={styles.lookupPanel}>
      <View style={styles.lookupHeader}>
        <View style={styles.lookupIcon}>
          <ReceiptText color="#0f766e" size={18} strokeWidth={2.5} />
        </View>
        <View style={styles.lookupCopy}>
          <Text style={styles.lookupTitle}>Buscar pedido</Text>
          <Text style={styles.lookupText}>Consulta el estado actualizado con ID y telefono.</Text>
        </View>
      </View>

      {lastOrder ? (
        <Pressable style={styles.lookupQuickFill} onPress={onUseLastOrder}>
          <View style={styles.lookupQuickCopy}>
            <Text style={styles.lookupQuickTitle}>Ultimo pedido: {lastOrder.id}</Text>
            <Text numberOfLines={1} style={styles.lookupQuickText}>
              {customerOrderStatusMeta[lastOrder.status].label} - {formatCurrency(lastOrder.total)}
            </Text>
          </View>
          <Text style={styles.lookupQuickButtonText}>Usar</Text>
        </Pressable>
      ) : null}

      <View style={styles.lookupFields}>
        <View style={styles.lookupInputShell}>
          <Search color="#64748b" size={16} />
          <TextInput
            autoCapitalize="characters"
            placeholder="MYD-..."
            placeholderTextColor="#94a3b8"
            style={styles.lookupInput}
            testID="lookup-order-id-input"
            value={orderId}
            onChangeText={onChangeOrderId}
          />
        </View>
        <View style={styles.lookupInputShell}>
          <Phone color="#64748b" size={16} />
          <TextInput
            keyboardType="phone-pad"
            placeholder="Telefono"
            placeholderTextColor="#94a3b8"
            style={styles.lookupInput}
            testID="lookup-phone-input"
            value={phone}
            onChangeText={onChangePhone}
            onSubmitEditing={onSubmit}
          />
        </View>
      </View>

      {message ? (
        <View style={styles.lookupMessage}>
          <AlertCircle color="#2563eb" size={14} />
          <Text style={styles.lookupMessageText}>{message}</Text>
        </View>
      ) : null}

      <Pressable
        disabled={isLoading}
        testID="lookup-submit-button"
        style={[styles.lookupButton, isLoading && styles.refreshOrderButtonDisabled]}
        onPress={onSubmit}
      >
        <Search color="#ffffff" size={16} strokeWidth={2.6} />
        <Text style={styles.lookupButtonText}>{isLoading ? 'Buscando...' : 'Consultar estado'}</Text>
      </Pressable>
    </View>
  );
}

export function SavedOrderCard({
  isSyncing,
  onRefresh,
  onResend,
  onRepeat,
  order,
  styles,
}: {
  isSyncing: boolean;
  onRefresh: () => void;
  onResend: () => void;
  onRepeat: () => void;
  order: SavedOrder;
  styles: CustomerStyles;
}) {
  const status = customerOrderStatusMeta[order.status];
  const statusPillStyle =
    status.tone === 'red'
      ? styles.savedStatusPillRed
      : status.tone === 'yellow'
        ? styles.savedStatusPillYellow
        : status.tone === 'blue'
          ? styles.savedStatusPillBlue
          : styles.savedStatusPillGreen;
  const statusTextStyle =
    status.tone === 'red'
      ? styles.savedStatusTextRed
      : status.tone === 'yellow'
        ? styles.savedStatusTextYellow
        : status.tone === 'blue'
          ? styles.savedStatusTextBlue
          : styles.savedStatusTextGreen;
  const syncLabel =
    order.syncStatus === 'queued'
      ? 'Pendiente de sincronizar'
      : order.syncStatus === 'failed'
        ? 'Sincronizacion pendiente'
        : order.syncStatus === 'syncing'
          ? 'Sincronizando'
          : '';
  const paymentTone = customerPaymentStatusTone[order.paymentStatus];
  const paymentPillStyle =
    paymentTone === 'red'
      ? styles.savedStatusPillRed
      : paymentTone === 'yellow'
        ? styles.savedStatusPillYellow
        : paymentTone === 'blue'
          ? styles.savedStatusPillBlue
          : styles.savedStatusPillGreen;
  const paymentTextStyle =
    paymentTone === 'red'
      ? styles.savedStatusTextRed
      : paymentTone === 'yellow'
        ? styles.savedStatusTextYellow
        : paymentTone === 'blue'
          ? styles.savedStatusTextBlue
          : styles.savedStatusTextGreen;
  const paymentProofLabel =
    order.paymentProofUploadStatus === 'failed'
      ? 'Comprobante requiere reintento'
      : order.paymentProofUploadStatus === 'queued'
        ? 'Comprobante en cola'
        : order.paymentProofUploadStatus === 'uploading'
          ? 'Comprobante subiendo'
          : order.paymentProofUploadStatus === 'uploaded'
            ? 'Comprobante enviado'
            : order.paymentOperationNumber
              ? `Operacion ${order.paymentOperationNumber}`
              : 'Comprobante con imagen adjunta';
  const paymentProofStatus =
    order.paymentProofUploadStatus ??
    (order.paymentProofImageUrl || order.paymentOperationNumber ? 'uploaded' : undefined);
  const paymentProofStatusLabel =
    paymentProofStatus === 'failed'
      ? 'Revisar'
      : paymentProofStatus === 'queued'
        ? 'Pendiente'
        : paymentProofStatus === 'uploading'
          ? 'Subiendo'
          : paymentProofStatus === 'uploaded'
            ? 'Enviado'
            : '';
  const paymentProofStatusStyle =
    paymentProofStatus === 'failed'
      ? styles.savedProofStatusDanger
      : paymentProofStatus === 'queued'
        ? styles.savedProofStatusPending
        : paymentProofStatus === 'uploading'
          ? styles.savedProofStatusInfo
          : styles.savedProofStatusSuccess;
  const paymentProofStatusTextStyle =
    paymentProofStatus === 'failed'
      ? styles.savedProofStatusTextDanger
      : paymentProofStatus === 'queued'
        ? styles.savedProofStatusTextPending
        : paymentProofStatus === 'uploading'
          ? styles.savedProofStatusTextInfo
          : styles.savedProofStatusTextSuccess;

  return (
    <View testID={`saved-order-card-${order.id}`} style={styles.savedOrderCard}>
      <View style={styles.savedOrderTop}>
        <View>
          <Text style={styles.savedOrderId}>{order.id}</Text>
          <Text style={styles.savedOrderDate}>{formatOrderDate(order.createdAt)}</Text>
        </View>
        <View style={[styles.savedStatusPill, statusPillStyle]}>
          <CheckCircle2 color={status.tone === 'red' ? '#b42318' : '#0f766e'} size={14} strokeWidth={2.6} />
          <Text style={[styles.savedStatusText, statusTextStyle]}>{status.label}</Text>
        </View>
      </View>

      <CustomerOrderProgress status={order.status} styles={styles} />

      <View style={styles.customerStatusInsight}>
        <View style={styles.customerStatusInsightIcon}>
          {order.status === 'cancelled' ? (
            <AlertCircle color="#b42318" size={15} strokeWidth={2.7} />
          ) : (
            <CheckCircle2 color="#0f766e" size={15} strokeWidth={2.7} />
          )}
        </View>
        <View style={styles.customerStatusInsightCopy}>
          <Text style={styles.customerStatusInsightTitle}>{status.detail}</Text>
          <Text style={styles.customerStatusInsightText}>{status.nextAction}</Text>
        </View>
      </View>

      {syncLabel ? (
        <View style={styles.syncNotice}>
          <WifiOff color="#b45309" size={15} />
          <Text style={styles.syncNoticeText}>{syncLabel}</Text>
        </View>
      ) : null}

      <View style={styles.savedOrderMetaGrid}>
        <View style={styles.savedOrderMetaItem}>
          <Truck color="#64748b" size={15} />
          <Text style={styles.savedOrderMetaText}>
            {order.deliveryMethod === 'delivery' ? 'Delivery' : 'Recojo'}
          </Text>
        </View>
        <View style={styles.savedOrderMetaItem}>
          <CreditCard color="#64748b" size={15} />
          <Text style={styles.savedOrderMetaText}>{order.paymentMethod}</Text>
        </View>
        <View style={[styles.savedOrderMetaItem, styles.savedPaymentStatusItem, paymentPillStyle]}>
          <Text style={[styles.savedStatusText, paymentTextStyle]}>{paymentStatusLabels[order.paymentStatus]}</Text>
        </View>
      </View>

      {order.paymentOperationNumber || order.paymentProofImageUrl ? (
        <View style={styles.savedPaymentProofPanel}>
          <ReceiptText color="#0f766e" size={15} strokeWidth={2.6} />
          <View style={styles.savedPaymentProofCopy}>
            <Text numberOfLines={1} style={styles.savedPaymentProofText}>
              {paymentProofLabel}
            </Text>
            <Text numberOfLines={1} style={styles.savedPaymentProofMeta}>
              {order.paymentProofLocalUri ? 'Imagen guardada localmente' : 'Listo para revision de pago'}
            </Text>
          </View>
          {paymentProofStatusLabel ? (
            <View style={[styles.savedProofStatusPill, paymentProofStatusStyle]}>
              <Text style={[styles.savedProofStatusText, paymentProofStatusTextStyle]}>
                {paymentProofStatusLabel}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.savedItems}>
        {order.items.slice(0, 3).map((item) => (
          <View key={`${order.id}-${item.productId}`} style={styles.savedItemLine}>
            <Text numberOfLines={1} style={styles.savedItemText}>
              {item.quantity} x {item.productName}
            </Text>
            <Text style={styles.savedItemPrice}>{formatCurrency(item.price * item.quantity)}</Text>
          </View>
        ))}
        {order.items.length > 3 ? (
          <Text style={styles.savedMoreText}>+{order.items.length - 3} productos mas</Text>
        ) : null}
      </View>

      <View style={styles.savedOrderFooter}>
        <View>
          <Text style={styles.savedTotalLabel}>Total</Text>
          <Text style={styles.savedTotalValue}>{formatCurrency(order.total)}</Text>
        </View>
        <View style={styles.savedOrderActions}>
          <Pressable
            disabled={isSyncing}
            style={[styles.refreshOrderButton, isSyncing && styles.refreshOrderButtonDisabled]}
            onPress={onRefresh}
          >
            <RefreshCw color="#0f172a" size={16} strokeWidth={2.6} />
            <Text style={styles.refreshOrderButtonText}>{isSyncing ? '...' : 'Estado'}</Text>
          </Pressable>
          <Pressable style={styles.refreshOrderButton} onPress={onResend}>
            <MessageCircle color="#0f172a" size={16} strokeWidth={2.6} />
            <Text style={styles.refreshOrderButtonText}>WhatsApp</Text>
          </Pressable>
          <Pressable testID={`repeat-order-${order.id}`} style={styles.repeatOrderButton} onPress={onRepeat}>
            <RotateCcw color="#ffffff" size={16} strokeWidth={2.6} />
            <Text style={styles.repeatOrderButtonText}>Repetir</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
