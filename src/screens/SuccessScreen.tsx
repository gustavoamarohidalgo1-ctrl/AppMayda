import { CheckCircle2, ShoppingBag } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getDeliveryZoneById } from '@appmayda/shared/customer';
import type { SavedOrder } from '@appmayda/shared/customer';
import { formatCurrency } from '@appmayda/shared/customer';
import { paymentStatusLabels } from '@appmayda/shared/customer';

export function SuccessScreen({
  lastOrderId,
  order,
  onStartNextOrder,
}: {
  lastOrderId: string;
  order: SavedOrder | null;
  onStartNextOrder: () => void;
}) {
  return (
    <View style={[styles.scrollContent, styles.successScreen]}>
      <View style={styles.successMark}>
        <CheckCircle2 color="#0f766e" size={40} strokeWidth={2.5} />
      </View>
      <Text style={styles.successTitle}>Pedido preparado</Text>
      <Text style={styles.successText}>
        Se genero el pedido {lastOrderId}. El resumen quedo listo para enviarse por WhatsApp.
      </Text>
      {order ? (
        <View style={styles.successSummary}>
          <View style={styles.summaryLine}>
            <Text style={styles.summaryLabel}>Cliente</Text>
            <Text numberOfLines={1} style={styles.summaryValue}>
              {order.customer.name}
            </Text>
          </View>
          <View style={styles.summaryLine}>
            <Text style={styles.summaryLabel}>Entrega</Text>
            <Text style={styles.summaryValue}>
              {order.deliveryMethod === 'delivery'
                ? getDeliveryZoneById(order.customer.deliveryZoneId)?.label ?? 'Delivery'
                : 'Recojo en tienda'}
            </Text>
          </View>
          <View style={styles.summaryLine}>
            <Text style={styles.summaryLabel}>Horario</Text>
            <Text style={styles.summaryValue}>{order.customer.deliveryWindow || 'Por coordinar'}</Text>
          </View>
          {order.customer.addressReference ? (
            <View style={styles.summaryLine}>
              <Text style={styles.summaryLabel}>Referencia</Text>
              <Text numberOfLines={1} style={styles.summaryValue}>
                {order.customer.addressReference}
              </Text>
            </View>
          ) : null}
          <View style={styles.summaryLine}>
            <Text style={styles.summaryLabel}>Productos</Text>
            <Text style={styles.summaryValue}>{order.items.length} lineas</Text>
          </View>
          <View style={styles.summaryLine}>
            <Text style={styles.summaryLabel}>Pago</Text>
            <Text style={styles.summaryValue}>{paymentStatusLabels[order.paymentStatus]}</Text>
          </View>
          {order.paymentOperationNumber || order.paymentProofImageUrl ? (
            <View style={styles.summaryLine}>
              <Text style={styles.summaryLabel}>Comprobante</Text>
              <Text numberOfLines={1} style={styles.summaryValue}>
                {order.paymentOperationNumber
                  ? `Operacion ${order.paymentOperationNumber}`
                  : 'Imagen adjunta'}
              </Text>
            </View>
          ) : null}
          <View style={styles.summaryLine}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{formatCurrency(order.total)}</Text>
          </View>
          {order.syncStatus === 'queued' || order.syncStatus === 'failed' ? (
            <Text style={styles.successSyncText}>Guardado localmente. Se sincronizara cuando vuelva la conexion.</Text>
          ) : null}
        </View>
      ) : null}
      <Pressable style={styles.primaryButton} onPress={onStartNextOrder}>
        <ShoppingBag color="#ffffff" size={19} strokeWidth={2.6} />
        <Text style={styles.primaryButtonText}>Hacer otro pedido</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 24,
  },
  successScreen: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  successMark: {
    alignItems: 'center',
    backgroundColor: '#e6f6f1',
    borderColor: '#99f6e4',
    borderWidth: 1,
    borderRadius: 8,
    height: 84,
    justifyContent: 'center',
    marginBottom: 18,
    width: 84,
  },
  successTitle: {
    color: '#0f172a',
    fontSize: 24,
    fontWeight: '900',
  },
  successText: {
    color: '#64748b',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    maxWidth: 300,
    textAlign: 'center',
  },
  successSummary: {
    alignSelf: 'stretch',
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    elevation: 2,
    gap: 8,
    marginVertical: 18,
    padding: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
  },
  successSyncText: {
    color: '#92400e',
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 17,
  },
  summaryLine: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryLabel: {
    color: '#64748b',
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
  },
  summaryValue: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '900',
    maxWidth: 190,
    textAlign: 'right',
  },
  totalLabel: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '900',
  },
  totalValue: {
    color: '#0f766e',
    fontSize: 22,
    fontWeight: '900',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#0b3b35',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    width: '100%',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
  },
});
