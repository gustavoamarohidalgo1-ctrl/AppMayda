import { AlertCircle, CheckCircle2, Clock3, ReceiptText, X } from 'lucide-react-native';
import { Image, type ImageStyle, StyleSheet, Text, View } from 'react-native';

import { AppButton, AppPanel, AppTextField } from '../ui';
import type { SelectedPaymentProofImage } from '../../hooks/useCheckoutFlow';
import type { PaymentMethod } from '../../types/shop';

export function PaymentProofBox({
  operationNumber,
  paymentMethod,
  paymentProofImage,
  onChangeOperationNumber,
  onPickPaymentProofImage,
  onRemovePaymentProofImage,
  uploadStatus,
}: {
  operationNumber: string;
  paymentMethod: Exclude<PaymentMethod, 'Efectivo'>;
  paymentProofImage: SelectedPaymentProofImage | null;
  onChangeOperationNumber: (value: string) => void;
  onPickPaymentProofImage: () => void;
  onRemovePaymentProofImage: () => void;
  uploadStatus?: 'failed' | 'pending' | 'queued' | 'uploaded' | 'uploading';
}) {
  const hasProofSignal = Boolean(paymentProofImage || operationNumber.trim());
  const status = uploadStatus ?? (hasProofSignal ? 'pending' : undefined);
  const statusMeta = status
    ? {
        failed: {
          icon: <AlertCircle color="#b42318" size={14} strokeWidth={2.7} />,
          label: 'Revisar',
          style: styles.statusDanger,
          textStyle: styles.statusTextDanger,
        },
        pending: {
          icon: <Clock3 color="#b45309" size={14} strokeWidth={2.7} />,
          label: 'Pendiente',
          style: styles.statusPending,
          textStyle: styles.statusTextPending,
        },
        queued: {
          icon: <Clock3 color="#b45309" size={14} strokeWidth={2.7} />,
          label: 'En cola',
          style: styles.statusPending,
          textStyle: styles.statusTextPending,
        },
        uploaded: {
          icon: <CheckCircle2 color="#0f766e" size={14} strokeWidth={2.7} />,
          label: 'Enviado',
          style: styles.statusSuccess,
          textStyle: styles.statusTextSuccess,
        },
        uploading: {
          icon: <Clock3 color="#1d4ed8" size={14} strokeWidth={2.7} />,
          label: 'Subiendo',
          style: styles.statusInfo,
          textStyle: styles.statusTextInfo,
        },
      }[status]
    : null;

  return (
    <AppPanel variant="muted" style={styles.box}>
      <View style={styles.header}>
        <View style={styles.titleCopy}>
          <Text style={styles.title}>Comprobante {paymentMethod}</Text>
          <Text style={styles.subtitle}>Registra la operacion para que tienda valide el pago sin ida y vuelta.</Text>
        </View>
        {statusMeta ? (
          <View testID="payment-proof-status" style={[styles.statusPill, statusMeta.style]}>
            {statusMeta.icon}
            <Text style={[styles.statusText, statusMeta.textStyle]}>{statusMeta.label}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.guide}>
        <ProofGuideStep label="1" text={`Paga por ${paymentMethod}`} />
        <ProofGuideStep label="2" text="Copia el numero" />
        <ProofGuideStep label="3" text="Adjunta captura" />
      </View>
      <AppTextField
        icon={<ReceiptText color="#64748b" size={18} />}
        inputStyle={styles.input}
        keyboardType="number-pad"
        label="Numero de operacion"
        placeholder="Ej. 845219"
        testID="payment-operation-number-input"
        value={operationNumber}
        onChangeText={onChangeOperationNumber}
      />
      <View style={styles.actions}>
        <AppButton
          icon={<ReceiptText color="#0f766e" size={16} strokeWidth={2.6} />}
          label={paymentProofImage ? 'Cambiar imagen' : 'Adjuntar imagen'}
          testID="payment-proof-pick-button"
          variant="success"
          onPress={onPickPaymentProofImage}
        />
        {paymentProofImage ? (
          <AppButton
            icon={<X color="#b42318" size={16} strokeWidth={2.6} />}
            label="Quitar"
            testID="payment-proof-remove-button"
            variant="danger"
            onPress={onRemovePaymentProofImage}
          />
        ) : null}
      </View>
      {paymentProofImage ? (
        <View testID="payment-proof-preview" style={styles.preview}>
          <Image
            source={{ uri: paymentProofImage.uri }}
            style={styles.previewImage as ImageStyle}
            testID="payment-proof-preview-image"
          />
          <View style={styles.previewCopy}>
            <Text numberOfLines={1} style={styles.previewText}>
              {paymentProofImage.fileName || 'Imagen adjunta'}
            </Text>
            <Text style={styles.previewMeta}>Se enviara junto con el pedido.</Text>
          </View>
        </View>
      ) : operationNumber.trim() ? (
        <View style={styles.operationNotice}>
          <ReceiptText color="#0f766e" size={15} strokeWidth={2.6} />
          <Text style={styles.operationNoticeText}>Numero registrado para revision del pago.</Text>
        </View>
      ) : null}
    </AppPanel>
  );
}

function ProofGuideStep({ label, text }: { label: string; text: string }) {
  return (
    <View style={styles.guideStep}>
      <View style={styles.guideStepBadge}>
        <Text style={styles.guideStepBadgeText}>{label}</Text>
      </View>
      <Text style={styles.guideStepText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  box: {
    padding: 12,
  },
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  guide: {
    backgroundColor: '#ffffff',
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    padding: 8,
  },
  guideStep: {
    alignItems: 'center',
    flexDirection: 'row',
    flexGrow: 1,
    gap: 6,
    minWidth: 112,
  },
  guideStepBadge: {
    alignItems: 'center',
    backgroundColor: '#0f766e',
    borderRadius: 8,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  guideStepBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  guideStepText: {
    color: '#475569',
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
  },
  input: {
    fontSize: 14,
    minHeight: 44,
  },
  operationNotice: {
    alignItems: 'center',
    backgroundColor: '#f0fdfa',
    borderColor: '#99f6e4',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    padding: 9,
  },
  operationNoticeText: {
    color: '#0f766e',
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  preview: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    padding: 8,
  },
  previewImage: {
    backgroundColor: '#eef4f8',
    borderRadius: 8,
    height: 46,
    width: 46,
  },
  previewCopy: {
    flex: 1,
  },
  previewMeta: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  previewText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '800',
  },
  statusDanger: {
    backgroundColor: '#fef2f2',
  },
  statusInfo: {
    backgroundColor: '#eff6ff',
  },
  statusPending: {
    backgroundColor: '#fffbeb',
  },
  statusPill: {
    alignItems: 'center',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  statusSuccess: {
    backgroundColor: '#ecfdf5',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '900',
  },
  statusTextDanger: {
    color: '#b42318',
  },
  statusTextInfo: {
    color: '#1d4ed8',
  },
  statusTextPending: {
    color: '#b45309',
  },
  statusTextSuccess: {
    color: '#0f766e',
  },
  title: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '900',
  },
  subtitle: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    marginTop: 2,
  },
  titleCopy: {
    flex: 1,
  },
});
