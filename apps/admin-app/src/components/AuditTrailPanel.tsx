import { ClipboardList } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { AuditEvent } from '@appmayda/shared/admin';

type AuditCategoryFilter = 'all' | 'cash' | 'config' | 'high' | 'order' | 'payment' | 'product' | 'security' | 'stock' | 'user';
type AuditDateFilter = '30d' | '7d' | 'all' | 'today';
type AuditRiskFilter = 'all' | 'high' | 'normal';

const auditCategoryOptions: Array<{ label: string; value: AuditCategoryFilter }> = [
  { label: 'Todos', value: 'all' },
  { label: 'Alto riesgo', value: 'high' },
  { label: 'Pedido', value: 'order' },
  { label: 'Pago', value: 'payment' },
  { label: 'Producto', value: 'product' },
  { label: 'Stock', value: 'stock' },
  { label: 'Caja', value: 'cash' },
  { label: 'Seguridad', value: 'security' },
  { label: 'Usuario', value: 'user' },
  { label: 'Config', value: 'config' },
];

const auditRiskOptions: Array<{ label: string; value: AuditRiskFilter }> = [
  { label: 'Todo riesgo', value: 'all' },
  { label: 'Alto', value: 'high' },
  { label: 'Normal', value: 'normal' },
];

const auditDateOptions: Array<{ label: string; value: AuditDateFilter }> = [
  { label: 'Todo', value: 'all' },
  { label: 'Hoy', value: 'today' },
  { label: '7 dias', value: '7d' },
  { label: '30 dias', value: '30d' },
];

const formatAuditDate = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');

  return `${day}/${month} ${hour}:${minute}`;
};

const getDateFilterStart = (dateFilter: AuditDateFilter) => {
  const now = new Date();

  if (dateFilter === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }

  if (dateFilter === '7d') {
    return now.getTime() - 7 * 24 * 60 * 60 * 1000;
  }

  if (dateFilter === '30d') {
    return now.getTime() - 30 * 24 * 60 * 60 * 1000;
  }

  return 0;
};

const matchesAuditCategory = (event: AuditEvent, category: AuditCategoryFilter) => {
  if (category === 'all') {
    return true;
  }

  if (category === 'high') {
    return event.riskLevel === 'high';
  }

  if (category === 'cash') {
    return event.action.includes('cash') || event.entityId.startsWith('cash-');
  }

  if (category === 'payment') {
    return event.action.includes('payment') || event.action.includes('pago');
  }

  if (category === 'product') {
    return event.entityType === 'product' || event.action.includes('price');
  }

  if (category === 'stock') {
    return event.entityType === 'stock' || event.action.includes('stock') || event.action.includes('inventory');
  }

  if (category === 'security') {
    return event.action.includes('login') || event.action.includes('session') || event.action.includes('admin_user');
  }

  if (category === 'user') {
    return event.entityType === 'admin_user';
  }

  if (category === 'config') {
    return event.entityType === 'category' || event.entityType === 'promotion' || event.action.includes('config') || event.action.includes('restore');
  }

  return event.entityType === category;
};

const isCriticalAuditEvent = (event: AuditEvent) =>
  event.riskLevel === 'high' ||
  event.action.includes('payment') ||
  event.action.includes('cash') ||
  event.action.includes('admin_user') ||
  event.action.includes('price') ||
  event.action.includes('stock') ||
  event.action.includes('cancel') ||
  event.action.includes('restore');

export function AuditTrailPanel({
  events,
  filterable = true,
  maxEvents,
  title = 'Cambios recientes',
}: {
  events: AuditEvent[];
  filterable?: boolean;
  maxEvents?: number;
  title?: string;
}) {
  const [categoryFilter, setCategoryFilter] = useState<AuditCategoryFilter>('all');
  const [dateFilter, setDateFilter] = useState<AuditDateFilter>('all');
  const [riskFilter, setRiskFilter] = useState<AuditRiskFilter>('all');
  const [actionQuery, setActionQuery] = useState('');
  const [actorQuery, setActorQuery] = useState('');
  const [entityQuery, setEntityQuery] = useState('');
  const [storeQuery, setStoreQuery] = useState('');
  const filteredEvents = useMemo(() => {
    const normalizedActionQuery = actionQuery.trim().toLowerCase();
    const normalizedActorQuery = actorQuery.trim().toLowerCase();
    const normalizedEntityQuery = entityQuery.trim().toLowerCase();
    const normalizedStoreQuery = storeQuery.trim().toLowerCase();
    const startTime = getDateFilterStart(dateFilter);

    return events.filter((event) => {
      const metadataStoreId = typeof event.metadata?.storeId === 'string'
        ? event.metadata.storeId
        : typeof event.metadata?.store_id === 'string'
          ? event.metadata.store_id
          : '';
      const createdTime = Date.parse(event.createdAt);
      const matchesDate = startTime === 0 || (!Number.isNaN(createdTime) && createdTime >= startTime);
      const matchesRisk = riskFilter === 'all' || event.riskLevel === riskFilter;
      const matchesAction =
        !normalizedActionQuery ||
        event.action.toLowerCase().includes(normalizedActionQuery) ||
        event.detail.toLowerCase().includes(normalizedActionQuery) ||
        event.entityId.toLowerCase().includes(normalizedActionQuery);
      const matchesActor =
        !normalizedActorQuery ||
        event.actorEmail.toLowerCase().includes(normalizedActorQuery) ||
        event.deviceId.toLowerCase().includes(normalizedActorQuery);
      const matchesStore =
        !normalizedStoreQuery ||
        metadataStoreId.toLowerCase().includes(normalizedStoreQuery);
      const matchesEntity =
        !normalizedEntityQuery ||
        event.entityId.toLowerCase().includes(normalizedEntityQuery) ||
        event.entityType.toLowerCase().includes(normalizedEntityQuery);

      return matchesAuditCategory(event, categoryFilter) && matchesDate && matchesRisk && matchesAction && matchesActor && matchesEntity && matchesStore;
    });
  }, [actionQuery, actorQuery, categoryFilter, dateFilter, entityQuery, events, riskFilter, storeQuery]);
  const visibleEvents = typeof maxEvents === 'number' ? filteredEvents.slice(0, maxEvents) : filteredEvents;
  const highRiskCount = events.filter((event) => event.riskLevel === 'high').length;
  const criticalEvents = filteredEvents.filter(isCriticalAuditEvent).slice(0, 5);
  const criticalSummary = [
    { label: 'Pagos', value: events.filter((event) => matchesAuditCategory(event, 'payment')).length },
    { label: 'Caja', value: events.filter((event) => matchesAuditCategory(event, 'cash')).length },
    { label: 'Stock', value: events.filter((event) => matchesAuditCategory(event, 'stock')).length },
    { label: 'Seguridad', value: events.filter((event) => matchesAuditCategory(event, 'security')).length },
  ];

  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <View>
          <Text style={styles.kicker}>Auditoria</Text>
          <Text style={styles.title}>{title}</Text>
        </View>
        <View style={styles.headerMeta}>
          <Text style={styles.countText}>{filteredEvents.length}</Text>
          <ClipboardList color="#0f172a" size={22} strokeWidth={2.4} />
        </View>
      </View>
      <View style={styles.summaryRow}>
        <Text style={styles.summaryPill}>Alto riesgo {highRiskCount}</Text>
        {criticalSummary.map((item) => (
          <Text key={item.label} style={styles.summaryPillMuted}>
            {item.label} {item.value}
          </Text>
        ))}
      </View>

      <View style={styles.criticalBox} testID="admin-audit-critical-center">
        <Text style={styles.criticalTitle}>Cambios criticos</Text>
        {criticalEvents.length > 0 ? (
          criticalEvents.map((event) => (
            <View key={`critical-${event.id}`} style={styles.criticalLine}>
              <View style={styles.criticalCopy}>
                <Text numberOfLines={1} style={styles.criticalAction}>
                  {event.action.replace(/_/g, ' ')}
                </Text>
                <Text numberOfLines={1} style={styles.criticalMeta}>
                  {event.entityType}:{event.entityId} · {event.actorEmail || 'local'} · {formatAuditDate(event.createdAt)}
                </Text>
              </View>
              <Text style={event.riskLevel === 'high' ? styles.criticalRiskHigh : styles.criticalRiskNormal}>
                {event.riskLevel === 'high' ? 'Alto' : 'Auditado'}
              </Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>Sin cambios criticos con los filtros actuales.</Text>
        )}
      </View>

      {filterable ? (
        <View style={styles.filters}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {auditCategoryOptions.map((option) => {
              const isActive = categoryFilter === option.value;

              return (
                <Pressable
                  key={option.value}
                  style={[styles.filterChip, isActive && styles.filterChipActive]}
                  onPress={() => setCategoryFilter(option.value)}
                >
                  <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {auditDateOptions.map((option) => {
              const isActive = dateFilter === option.value;

              return (
                <Pressable
                  key={option.value}
                  style={[styles.dateChip, isActive && styles.dateChipActive]}
                  onPress={() => setDateFilter(option.value)}
                >
                  <Text style={[styles.dateChipText, isActive && styles.dateChipTextActive]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {auditRiskOptions.map((option) => {
              const isActive = riskFilter === option.value;

              return (
                <Pressable
                  key={option.value}
                  style={[styles.dateChip, isActive && styles.dateChipActive]}
                  onPress={() => setRiskFilter(option.value)}
                >
                  <Text style={[styles.dateChipText, isActive && styles.dateChipTextActive]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.filterInputs}>
            <TextInput
              autoCapitalize="none"
              placeholder="Accion o detalle"
              placeholderTextColor="#94a3b8"
              style={styles.filterInput}
              value={actionQuery}
              onChangeText={setActionQuery}
            />
            <TextInput
              autoCapitalize="none"
              placeholder="Usuario"
              placeholderTextColor="#94a3b8"
              style={styles.filterInput}
              value={actorQuery}
              onChangeText={setActorQuery}
            />
            <TextInput
              autoCapitalize="none"
              placeholder="Entidad"
              placeholderTextColor="#94a3b8"
              style={styles.filterInput}
              value={entityQuery}
              onChangeText={setEntityQuery}
            />
            <TextInput
              autoCapitalize="none"
              placeholder="Tienda"
              placeholderTextColor="#94a3b8"
              style={styles.filterInput}
              value={storeQuery}
              onChangeText={setStoreQuery}
            />
          </View>
        </View>
      ) : null}

      {visibleEvents.length === 0 ? (
        <Text style={styles.emptyText}>Aun no hay cambios registrados.</Text>
      ) : (
        visibleEvents.map((event) => (
          <View key={event.id} style={styles.auditLine}>
            <View style={[styles.auditActionBox, event.riskLevel === 'high' && styles.auditActionBoxHigh]}>
              <Text style={styles.auditActionText}>{event.entityType.slice(0, 3).toUpperCase()}</Text>
            </View>
            <View style={styles.auditCopy}>
              <Text numberOfLines={1} style={styles.auditTitle}>
                {event.action.replace(/_/g, ' ')}
              </Text>
              <Text numberOfLines={1} style={styles.auditDetail}>
                {event.detail} · {event.entityId} · {event.actorEmail || 'local'} · {event.deviceId || 'device'} ·{' '}
                {formatAuditDate(event.createdAt)}
              </Text>
            </View>
            {event.riskLevel === 'high' ? (
              <View style={styles.riskPill}>
                <Text style={styles.riskPillText}>Alto</Text>
              </View>
            ) : null}
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    marginBottom: 12,
    padding: 14,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  headerMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  countText: {
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    color: '#475569',
    fontSize: 12,
    fontWeight: '900',
    minWidth: 28,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 4,
    textAlign: 'center',
  },
  kicker: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  title: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryPill: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderRadius: 8,
    borderWidth: 1,
    color: '#b42318',
    fontSize: 11,
    fontWeight: '900',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  summaryPillMuted: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    color: '#475569',
    fontSize: 11,
    fontWeight: '900',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  emptyText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  criticalAction: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  criticalBox: {
    backgroundColor: '#f8fafc',
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    padding: 10,
  },
  criticalCopy: {
    flex: 1,
    minWidth: 0,
  },
  criticalLine: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 9,
    justifyContent: 'space-between',
  },
  criticalMeta: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
  criticalRiskHigh: {
    color: '#b42318',
    fontSize: 11,
    fontWeight: '900',
  },
  criticalRiskNormal: {
    color: '#0f766e',
    fontSize: 11,
    fontWeight: '900',
  },
  criticalTitle: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '900',
  },
  filters: {
    gap: 8,
  },
  filterRow: {
    gap: 8,
    paddingRight: 4,
  },
  filterChip: {
    backgroundColor: '#f8fafc',
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  filterChipActive: {
    backgroundColor: '#0b3b35',
    borderColor: '#0b3b35',
  },
  filterChipText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '900',
  },
  filterChipTextActive: {
    color: '#ffffff',
  },
  dateChip: {
    backgroundColor: '#ffffff',
    borderColor: '#dbeafe',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dateChipActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#2563eb',
  },
  dateChipText: {
    color: '#2563eb',
    fontSize: 12,
    fontWeight: '900',
  },
  dateChipTextActive: {
    color: '#1d4ed8',
  },
  filterInputs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterInput: {
    backgroundColor: '#f8fafc',
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    color: '#0f172a',
    flexBasis: 150,
    flexGrow: 1,
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  auditLine: {
    alignItems: 'center',
    borderTopColor: '#f1f5f9',
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 10,
    paddingTop: 10,
  },
  auditActionBox: {
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    height: 38,
    justifyContent: 'center',
    width: 44,
  },
  auditActionBoxHigh: {
    backgroundColor: '#fef2f2',
  },
  auditActionText: {
    color: '#2563eb',
    fontSize: 11,
    fontWeight: '900',
  },
  auditCopy: {
    flex: 1,
  },
  auditTitle: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  auditDetail: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },
  riskPill: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  riskPillText: {
    color: '#b42318',
    fontSize: 11,
    fontWeight: '900',
  },
});
