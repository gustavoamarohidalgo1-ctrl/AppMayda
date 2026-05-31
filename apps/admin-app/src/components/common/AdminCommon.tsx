import type * as React from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ClipboardList, LockKeyhole, Trash2 } from 'lucide-react-native';

import { styles } from '../../styles/adminStyles';
import type { StrongConfirmationRequest } from '../../types/admin';



export function StrongConfirmationModal({
  input,
  onChangeInput,
  onChangeReason,
  onClose,
  onConfirm,
  reason,
  request,
}: {
  input: string;
  onChangeInput: (value: string) => void;
  onChangeReason: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
  reason: string;
  request: StrongConfirmationRequest | null;
}) {
  return (
    <Modal visible={request !== null} animationType="fade" transparent>
      <View style={styles.modalOverlay}>
        <View testID="strong-confirmation-modal" style={styles.confirmationCard}>
          {request ? (
            <>
              <View style={styles.confirmationIcon}>
                <LockKeyhole color="#ffffff" size={24} strokeWidth={2.5} />
              </View>
              <Text style={styles.confirmationTitle}>{request.title}</Text>
              <Text style={styles.confirmationText}>{request.message}</Text>
              {request.requiresOwnerApproval ? (
                <Text style={styles.confirmationText}>Aprobacion del dueno requerida.</Text>
              ) : null}
              <Text style={styles.confirmationPhrase}>{request.phrase}</Text>
              {request.reasonRequired ? (
                <AdminField
                  label={request.reasonLabel ?? 'Motivo'}
                  multiline
                  placeholder={`Minimo ${request.minimumReasonLength ?? 12} caracteres`}
                  testID="strong-confirmation-reason-input"
                  value={reason}
                  onChangeText={onChangeReason}
                />
              ) : null}
              <AdminField
                autoCapitalize="characters"
                label="Confirmacion"
                placeholder={request.phrase}
                testID="strong-confirmation-input"
                value={input}
                onChangeText={onChangeInput}
              />
              <View style={styles.confirmationActions}>
                <Pressable style={styles.secondaryAction} onPress={onClose}>
                  <Text style={styles.secondaryActionText}>Cancelar</Text>
                </Pressable>
                <Pressable testID="strong-confirmation-submit-button" style={styles.confirmationDangerButton} onPress={onConfirm}>
                  <Trash2 color="#ffffff" size={15} strokeWidth={2.5} />
                  <Text style={styles.confirmationDangerText}>Confirmar</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

export function AdminTabButton({
  active,
  icon,
  label,
  onPress,
  testID,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable testID={testID} style={[styles.tabButton, active && styles.tabButtonActive]} onPress={onPress}>
      {icon}
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function AdminLoadingState() {
  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.loadingHero} />
      <View style={styles.loadingGrid}>
        {[0, 1, 2, 3].map((item) => (
          <View key={item} style={styles.loadingCard}>
            <View style={styles.loadingIcon} />
            <View style={styles.loadingLineWide} />
            <View style={styles.loadingLine} />
          </View>
        ))}
      </View>
      <View style={styles.loadingPanel}>
        <View style={styles.loadingLineWide} />
        <View style={styles.loadingLine} />
        <View style={styles.loadingLineWide} />
      </View>
    </ScrollView>
  );
}

export function EmptyAdminState({ text, title }: { text: string; title: string }) {
  return (
    <View style={styles.emptyState}>
      <ClipboardList color="#64748b" size={28} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function ControlItem({
  label,
  tone,
  value,
}: {
  label: string;
  tone: 'blue' | 'dark' | 'green' | 'red';
  value: string;
}) {
  const toneStyle =
    tone === 'blue'
      ? styles.controlDotBlue
      : tone === 'green'
        ? styles.controlDotGreen
        : tone === 'red'
          ? styles.controlDotRed
          : styles.controlDotDark;

  return (
    <View style={styles.controlItem}>
      <View style={[styles.controlDot, toneStyle]} />
      <Text style={styles.controlLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.controlValue}>
        {value}
      </Text>
    </View>
  );
}

export function AdminField({
  editable,
  label,
  multiline,
  style,
  ...props
}: React.ComponentProps<typeof TextInput> & { label: string }) {
  const isDisabled = editable === false;

  return (
    <View style={styles.adminField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        editable={editable}
        multiline={multiline}
        placeholderTextColor="#94a3b8"
        style={[styles.adminInput, multiline && styles.adminInputTall, isDisabled && styles.adminInputDisabled, style]}
      />
    </View>
  );
}
