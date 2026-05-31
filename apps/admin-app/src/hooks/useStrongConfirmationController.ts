import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import {
  approveCriticalApprovalRequest,
  createCriticalApprovalRequest,
  isStrongConfirmationMatch,
  type AdminRole,
  type AdminTab,
  type AuditEntityType,
  type AuditEvent,
  type CriticalApprovalRequest,
  type RecordAppErrorEventInput,
} from '@appmayda/shared/admin';

import type { StrongConfirmationRequest } from '../types/admin';

type RecordAdminAudit = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

type RecordAdminError = (
  error: unknown,
  context: Omit<RecordAppErrorEventInput, 'appSurface' | 'error'>,
) => Promise<void>;

export function useStrongConfirmationController({
  activeTab,
  adminEmail,
  adminRole,
  isRemoteAvailable,
  recordApprovalRequest,
  recordAdminAudit,
  recordAdminError,
}: {
  activeTab: AdminTab;
  adminEmail?: string;
  adminRole: AdminRole;
  isRemoteAvailable: boolean;
  recordApprovalRequest?: (request: CriticalApprovalRequest) => Promise<void>;
  recordAdminAudit: RecordAdminAudit;
  recordAdminError: RecordAdminError;
}) {
  const [strongConfirmation, setStrongConfirmation] = useState<StrongConfirmationRequest | null>(null);
  const [strongConfirmationInput, setStrongConfirmationInput] = useState('');
  const [strongConfirmationReason, setStrongConfirmationReason] = useState('');

  const closeStrongConfirmation = useCallback(() => {
    setStrongConfirmation(null);
    setStrongConfirmationInput('');
    setStrongConfirmationReason('');
  }, []);

  const requestStrongConfirmation = useCallback((request: StrongConfirmationRequest) => {
    setStrongConfirmationInput('');
    setStrongConfirmationReason('');
    setStrongConfirmation(request);
  }, []);

  const confirmStrongAction = useCallback(async () => {
    if (!strongConfirmation) {
      return;
    }

    if (strongConfirmation.requiresRemote && !isRemoteAvailable) {
      Alert.alert(
        'Accion bloqueada en modo local/offline',
        'Esta accion critica requiere conexion remota para evitar diferencias entre caja, pedidos, inventario o auditoria.',
      );
      return;
    }

    if (!isStrongConfirmationMatch(strongConfirmationInput, strongConfirmation.phrase)) {
      Alert.alert('Confirmacion requerida', `Escribe exactamente: ${strongConfirmation.phrase}`);
      return;
    }

    const approvalReason = strongConfirmationReason.trim();
    const minimumReasonLength = strongConfirmation.minimumReasonLength ?? 12;

    const createApprovalRequest = () => strongConfirmation.approvalRequirement
      ? createCriticalApprovalRequest({
          evidence: {
            action: strongConfirmation.action,
            detail: strongConfirmation.detail,
            entityType: strongConfirmation.entityType,
            screen: activeTab,
          },
          reason: approvalReason,
          requestedBy: adminEmail ?? 'admin-local',
          requestedRole: adminRole,
          requirement: strongConfirmation.approvalRequirement,
          targetId: strongConfirmation.entityId,
        })
      : null;

    if (strongConfirmation.reasonRequired && approvalReason.length < minimumReasonLength) {
      const blockedRequest = createApprovalRequest();

      if (blockedRequest) {
        await recordApprovalRequest?.(blockedRequest);
      }

      Alert.alert('Motivo requerido', `Escribe un motivo de al menos ${minimumReasonLength} caracteres.`);
      return;
    }

    if (strongConfirmation.requiresOwnerApproval && adminRole !== 'owner') {
      const pendingRequest = createApprovalRequest();

      if (pendingRequest) {
        await recordApprovalRequest?.(pendingRequest);
      }

      Alert.alert(
        'Aprobacion del dueno requerida',
        pendingRequest
          ? 'La solicitud quedo guardada en la bandeja de aprobaciones.'
          : 'Solo el rol dueno puede aprobar esta accion critica.',
      );
      return;
    }

    try {
      await strongConfirmation.onConfirm(approvalReason || undefined);
      const approvalRequest = createApprovalRequest();

      if (approvalRequest) {
        await recordApprovalRequest?.(
          approveCriticalApprovalRequest({
            approvedBy: adminEmail ?? 'owner-local',
            request: approvalRequest,
          }),
        );
      }

      await recordAdminAudit(
        `${strongConfirmation.action}_confirmed`,
        strongConfirmation.entityType,
        strongConfirmation.entityId,
        strongConfirmation.detail,
        'high',
        {
          approval_confirmed_by: adminEmail ?? null,
          approval_reason: approvalReason || null,
          requires_owner_approval: Boolean(strongConfirmation.requiresOwnerApproval),
        },
      );
      closeStrongConfirmation();
    } catch (error) {
      await recordAdminError(error, {
        action: `${strongConfirmation.action}_failed`,
        entityId: strongConfirmation.entityId,
        entityType: strongConfirmation.entityType,
        screen: activeTab,
        severity: 'error',
      });
      Alert.alert('No se pudo completar', 'Intenta nuevamente o revisa la conexion.');
    }
  }, [
    activeTab,
    adminEmail,
    adminRole,
    closeStrongConfirmation,
    isRemoteAvailable,
    recordApprovalRequest,
    recordAdminAudit,
    recordAdminError,
    strongConfirmation,
    strongConfirmationInput,
    strongConfirmationReason,
  ]);

  return {
    closeStrongConfirmation,
    confirmStrongAction,
    requestStrongConfirmation,
    setStrongConfirmationInput,
    setStrongConfirmationReason,
    strongConfirmation,
    strongConfirmationInput,
    strongConfirmationReason,
  };
}
