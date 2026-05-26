import { Pressable, ScrollView, Text, View } from 'react-native';
import { BadgeCheck, ClipboardList } from 'lucide-react-native';

import { formatCurrency } from '@appmayda/shared/admin';
import type { AdminOrder, OrderStatus } from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';
import { formatAgeLabel, getOrderAgeMinutes, isDelayedOrder, orderStatusMeta } from './orderPresentation';

export function OrderStatusPanel({ counts }: { counts: Record<OrderStatus, number> }) {
  const statusItems: Array<{ key: OrderStatus; label: string }> = [
    { key: 'pending', label: 'Pendientes' },
    { key: 'confirmed', label: 'Confirmados' },
    { key: 'ready', label: 'Listos' },
    { key: 'delivered', label: 'Entregados' },
  ];

  return (
    <View style={styles.statusOverviewPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Pedidos por estado</Text>
          <Text style={styles.controlTitle}>Flujo de atencion</Text>
        </View>
        <ClipboardList color="#0f172a" size={22} strokeWidth={2.4} />
      </View>
      <View style={styles.statusOverviewGrid}>
        {statusItems.map((item) => {
          const meta = orderStatusMeta[item.key];

          return (
            <View key={item.key} style={[styles.statusOverviewItem, { backgroundColor: meta.bg }]}>
              <Text style={[styles.statusOverviewValue, { color: meta.color }]}>{counts[item.key]}</Text>
              <Text style={[styles.statusOverviewLabel, { color: meta.color }]}>{item.label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function OrderKanbanPanel({
  canChangeStatus,
  onChangeStatus,
  onContactCustomer,
  onSelectStatus,
  orders,
}: {
  canChangeStatus: (currentStatus: OrderStatus, nextStatus: OrderStatus) => boolean;
  onChangeStatus: (orderId: string, status: AdminOrder['status']) => void;
  onContactCustomer: (order: AdminOrder) => void;
  orders: AdminOrder[];
  onSelectStatus: (status: OrderStatus) => void;
}) {
  const stages: Array<{ key: OrderStatus; label: string }> = [
    { key: 'pending', label: 'Pendiente' },
    { key: 'confirmed', label: 'Confirmado' },
    { key: 'ready', label: 'Listo' },
    { key: 'delivered', label: 'Entregado' },
  ];

  return (
    <View style={styles.kanbanPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Kanban</Text>
          <Text style={styles.controlTitle}>Pedidos por etapa</Text>
        </View>
        <ClipboardList color="#0f172a" size={22} strokeWidth={2.4} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kanbanColumns}>
        {stages.map((stage) => {
          const stageOrders = orders.filter((order) => order.status === stage.key);
          const stageTotal = stageOrders.reduce((total, order) => total + order.total, 0);
          const status = orderStatusMeta[stage.key];

          return (
            <View
              key={stage.key}
              style={[styles.kanbanColumn, { borderColor: status.bg }]}
            >
              <Pressable style={styles.kanbanColumnTop} onPress={() => onSelectStatus(stage.key)}>
                <View>
                  <Text style={[styles.kanbanStage, { color: status.color }]}>{stage.label}</Text>
                  <Text style={styles.kanbanAmount}>{formatCurrency(stageTotal)}</Text>
                </View>
                <Text style={styles.kanbanCount}>{stageOrders.length}</Text>
              </Pressable>

              <View style={styles.kanbanOrderList}>
                {stageOrders.slice(0, 4).map((order) => (
                  <KanbanOrderMiniCard
                    key={`kanban-${order.id}`}
                    canChangeStatus={canChangeStatus}
                    order={order}
                    onChangeStatus={onChangeStatus}
                    onContactCustomer={onContactCustomer}
                  />
                ))}
                {stageOrders.length === 0 ? (
                  <Text style={styles.kanbanEmptyText}>Sin pedidos en esta etapa.</Text>
                ) : null}
                {stageOrders.length > 4 ? (
                  <Pressable style={styles.kanbanMoreButton} onPress={() => onSelectStatus(stage.key)}>
                    <Text style={styles.kanbanMoreText}>Ver {stageOrders.length - 4} mas</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function KanbanOrderMiniCard({
  canChangeStatus,
  onChangeStatus,
  onContactCustomer,
  order,
}: {
  canChangeStatus: (currentStatus: OrderStatus, nextStatus: OrderStatus) => boolean;
  onChangeStatus: (orderId: string, status: AdminOrder['status']) => void;
  onContactCustomer: (order: AdminOrder) => void;
  order: AdminOrder;
}) {
  const nextStatus =
    order.status === 'pending'
      ? 'confirmed'
      : order.status === 'confirmed'
        ? 'ready'
        : order.status === 'ready'
          ? 'delivered'
          : null;
  const allowedNextStatus = nextStatus && canChangeStatus(order.status, nextStatus) ? nextStatus : null;
  const delayed = isDelayedOrder(order);

  return (
    <View style={[styles.kanbanOrderCard, delayed && styles.kanbanOrderCardDelayed]}>
      <Pressable style={styles.kanbanOrderMain} onPress={() => onContactCustomer(order)}>
        <Text style={styles.kanbanOrderId}>{order.id}</Text>
        <Text numberOfLines={1} style={styles.kanbanOrderCustomer}>{order.customerName}</Text>
        <View style={styles.kanbanOrderMetaRow}>
          <Text style={[styles.kanbanOrderMeta, delayed && styles.kanbanOrderMetaDelayed]}>
            {formatAgeLabel(getOrderAgeMinutes(order.createdAt))}
          </Text>
          <Text style={styles.kanbanOrderTotal}>{formatCurrency(order.total)}</Text>
        </View>
      </Pressable>
      {allowedNextStatus ? (
        <Pressable style={styles.kanbanOrderAction} onPress={() => onChangeStatus(order.id, allowedNextStatus)}>
          <Text style={styles.kanbanOrderActionText}>
            {allowedNextStatus === 'confirmed' ? 'Confirmar' : allowedNextStatus === 'ready' ? 'Listo' : 'Entregar'}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.kanbanOrderClosed}>
          <BadgeCheck color="#0f766e" size={14} />
          <Text style={styles.kanbanOrderClosedText}>Cerrado</Text>
        </View>
      )}
    </View>
  );
}
