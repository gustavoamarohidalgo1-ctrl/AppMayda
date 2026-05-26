import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Gift, MessageCircle, Share2 } from 'lucide-react-native';

import { Button } from '@appmayda/shared/components/ui';
import { formatCurrency, getCustomerCrmTagLabel, getCustomerLoyaltyLevelLabel } from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';
import type { CustomerInsight } from '../../types/admin';
import { ControlItem } from '../common/AdminCommon';
import { formatOrderDate } from '../orders/orderPresentation';

export function CustomerCard({
  customer,
  onBirthdayPromotion,
  onContact,
  onReferral,
  onSaveBirthday,
  onSaveNote,
}: {
  customer: CustomerInsight;
  onBirthdayPromotion: (customer: CustomerInsight) => void;
  onContact: (customer: CustomerInsight) => void;
  onReferral: (customer: CustomerInsight) => void;
  onSaveBirthday: (birthDate: string) => void;
  onSaveNote: (note: string) => void;
}) {
  const [noteDraft, setNoteDraft] = useState(customer.note ?? '');
  const [birthdayDraft, setBirthdayDraft] = useState(customer.birthDate ?? '');
  const loyaltyCoupon = customer.loyalty.automaticCoupon;
  const birthdayPromotion = customer.loyalty.birthdayPromotion;
  const loyaltyLines = [
    loyaltyCoupon
      ? `Cupon ${loyaltyCoupon.code.toUpperCase()} · S/ ${loyaltyCoupon.discountAmount.toFixed(2)} desde S/ ${loyaltyCoupon.minAmount.toFixed(2)}`
      : `Faltan ${formatCurrency(customer.loyalty.nextRewardAmount)} para el proximo cupon`,
    birthdayPromotion
      ? `${birthdayPromotion.label} · ${birthdayPromotion.code.toUpperCase()}`
      : customer.birthDate
        ? 'Cumpleanos registrado'
        : 'Cumpleanos pendiente',
    `Referido ${customer.loyalty.referralCode}`,
    ...customer.loyalty.benefits,
  ];
  const segmentStyle =
    customer.segment === 'alto_valor'
      ? styles.segmentHighValue
      : customer.segment === 'frecuente'
      ? styles.segmentFrequent
      : customer.segment === 'inactivo'
        ? styles.segmentInactive
        : styles.segmentNew;

  useEffect(() => {
    setNoteDraft(customer.note ?? '');
  }, [customer.note, customer.phone]);

  useEffect(() => {
    setBirthdayDraft(customer.birthDate ?? '');
  }, [customer.birthDate, customer.phone]);

  return (
    <View style={styles.customerCard}>
      <View style={styles.customerTopRow}>
        <View>
          <Text style={styles.customerName}>{customer.name}</Text>
          <Text style={styles.customerPhone}>{customer.phone}</Text>
        </View>
        <View style={[styles.segmentPill, segmentStyle]}>
          <Text style={styles.segmentText}>{getCustomerCrmTagLabel(customer.segment)}</Text>
        </View>
      </View>
      <View style={styles.customerTagRow}>
        {customer.tags.map((tag) => (
          <View key={`${customer.phone}-${tag}`} style={styles.customerTagPill}>
            <Text style={styles.customerTagText}>{getCustomerCrmTagLabel(tag)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.customerStatsGrid}>
        <ControlItem label="Pedidos" value={String(customer.orderCount)} tone="blue" />
        <ControlItem label="Total gastado" value={formatCurrency(customer.totalSpent)} tone="green" />
        <ControlItem label="Ultimo pedido" value={formatOrderDate(customer.lastOrderAt)} tone="dark" />
        <ControlItem label="Frecuencia" value={customer.frequencyLabel} tone="dark" />
        <ControlItem label="Sin comprar" value={`${customer.daysSinceLastOrder} dias`} tone={customer.daysSinceLastOrder >= 21 ? 'red' : 'green'} />
        <ControlItem label="Direccion" value={customer.address || 'Sin direccion'} tone="dark" />
        <ControlItem label="Puntos" value={String(customer.loyalty.points)} tone="blue" />
        <ControlItem label="Nivel" value={getCustomerLoyaltyLevelLabel(customer.loyalty.level)} tone="green" />
        <ControlItem label="Prox. cupon" value={formatCurrency(customer.loyalty.nextRewardAmount)} tone="dark" />
      </View>
      <View style={customer.daysSinceLastOrder >= 21 ? styles.customerReminderBox : styles.customerReminderOkBox}>
        <Text style={styles.customerFavoriteTitle}>{customer.reminderLabel}</Text>
        <Text style={styles.customerReminderText}>
          {customer.campaignReason}
          {customer.lastContactedAt ? ` · ultimo contacto ${formatOrderDate(customer.lastContactedAt)}` : ''}
        </Text>
      </View>
      <View style={styles.customerFavoriteBox}>
        <Text style={styles.customerFavoriteTitle}>Fidelizacion</Text>
        {loyaltyLines.map((line) => (
          <View key={`${customer.phone}-${line}`} style={styles.customerFavoriteLine}>
            <Text numberOfLines={1} style={styles.customerFavoriteName}>
              {line}
            </Text>
          </View>
        ))}
        <TextInput
          placeholder="Cumpleanos YYYY-MM-DD"
          placeholderTextColor="#94a3b8"
          style={[styles.customerNoteInput, styles.customerBirthdayInput]}
          value={birthdayDraft}
          onChangeText={setBirthdayDraft}
        />
        <Button
          label="Guardar cumpleanos"
          variant="secondary"
          disabled={birthdayDraft.trim() === (customer.birthDate ?? '').trim()}
          onPress={() => onSaveBirthday(birthdayDraft)}
        />
      </View>
      <View style={styles.customerHistory}>
        <Text style={styles.customerFavoriteTitle}>Historial de pedidos</Text>
        {customer.orders.map((order) => (
          <View key={order.id} style={styles.customerOrderLine}>
            <View style={styles.customerOrderCopy}>
              <Text style={styles.customerOrderId}>{order.id}</Text>
              <Text style={styles.customerOrderMeta}>{formatOrderDate(order.createdAt)} · {order.status}</Text>
            </View>
            <Text style={styles.customerOrderTotal}>{formatCurrency(order.total)}</Text>
          </View>
        ))}
      </View>
      {customer.favoriteProducts.length > 0 ? (
        <View style={styles.customerFavoriteBox}>
          <Text style={styles.customerFavoriteTitle}>Productos favoritos</Text>
          {customer.favoriteProducts.map((product) => (
            <View key={`${customer.phone}-${product.name}`} style={styles.customerFavoriteLine}>
              <Text numberOfLines={1} style={styles.customerFavoriteName}>
                {product.name}
              </Text>
              <Text style={styles.customerFavoriteQty}>{product.quantity} u.</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.customerNoteBox}>
        <Text style={styles.customerFavoriteTitle}>Nota interna</Text>
        <TextInput
          multiline
          placeholder="Ej. prefiere delivery por la tarde"
          placeholderTextColor="#94a3b8"
          style={styles.customerNoteInput}
          value={noteDraft}
          onChangeText={setNoteDraft}
        />
        <Button
          label="Guardar nota"
          variant="secondary"
          disabled={noteDraft.trim() === (customer.note ?? '').trim()}
          onPress={() => onSaveNote(noteDraft)}
        />
      </View>
      <Pressable style={styles.customerContactButton} onPress={() => onContact(customer)}>
        <MessageCircle color="#ffffff" size={16} strokeWidth={2.5} />
        <Text style={styles.customerContactText}>Escribir por WhatsApp</Text>
      </Pressable>
      <View style={styles.notificationActionRow}>
        <Pressable style={styles.notificationActionButton} onPress={() => onReferral(customer)}>
          <Share2 color="#0f766e" size={14} strokeWidth={2.5} />
          <Text style={styles.notificationActionText}>Referido</Text>
        </Pressable>
        {birthdayPromotion?.active ? (
          <Pressable style={styles.notificationActionButton} onPress={() => onBirthdayPromotion(customer)}>
            <Gift color="#0f766e" size={14} strokeWidth={2.5} />
            <Text style={styles.notificationActionText}>Promo cumple</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
