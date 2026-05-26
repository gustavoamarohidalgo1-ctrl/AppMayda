import type * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { AlertCircle, CreditCard, ShoppingBag, Truck } from 'lucide-react-native';

import { formatCurrency } from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';

export function OrderCommandPanel({
  activeCount,
  delayedCount,
  filteredCount,
  onShowActive,
  onShowDelayed,
  onShowReady,
  pendingCashTotal,
  readyCount,
}: {
  activeCount: number;
  delayedCount: number;
  filteredCount: number;
  onShowActive: () => void;
  onShowDelayed: () => void;
  onShowReady: () => void;
  pendingCashTotal: number;
  readyCount: number;
}) {
  return (
    <View style={styles.orderCommandPanel}>
      <View style={styles.orderCommandHeader}>
        <View>
          <Text style={styles.orderCommandKicker}>Mesa de pedidos</Text>
          <Text style={styles.orderCommandTitle}>Prioriza sin perder contexto</Text>
        </View>
        <View style={styles.orderCommandBadge}>
          <Text style={styles.orderCommandBadgeValue}>{filteredCount}</Text>
          <Text style={styles.orderCommandBadgeLabel}>visibles</Text>
        </View>
      </View>

      <View style={styles.orderCommandGrid}>
        <OrderCommandMetric
          icon={<ShoppingBag color="#2563eb" size={17} />}
          label="Activos"
          value={String(activeCount)}
          onPress={onShowActive}
        />
        <OrderCommandMetric
          icon={<AlertCircle color="#b42318" size={17} />}
          label="Atrasados"
          value={String(delayedCount)}
          onPress={onShowDelayed}
        />
        <OrderCommandMetric
          icon={<Truck color="#0f766e" size={17} />}
          label="Listos"
          value={String(readyCount)}
          onPress={onShowReady}
        />
        <OrderCommandMetric
          icon={<CreditCard color="#b45309" size={17} />}
          label="Efectivo"
          value={formatCurrency(pendingCashTotal)}
          onPress={onShowActive}
        />
      </View>
    </View>
  );
}

export function OrderCommandMetric({
  icon,
  label,
  onPress,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  value: string;
}) {
  return (
    <Pressable style={styles.orderCommandMetric} onPress={onPress}>
      <View style={styles.orderCommandMetricIcon}>{icon}</View>
      <View style={styles.orderCommandMetricCopy}>
        <Text style={styles.orderCommandMetricLabel}>{label}</Text>
        <Text numberOfLines={1} style={styles.orderCommandMetricValue}>
          {value}
        </Text>
      </View>
    </Pressable>
  );
}
