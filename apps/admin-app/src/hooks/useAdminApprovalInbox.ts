import { useCallback, useEffect, useState } from 'react';

import {
  loadApprovalRequests,
  resolveApprovalRequestWithRpc,
  saveApprovalRequest,
  type AuditEntityType,
  type AuditEvent,
  type CriticalApprovalRequest,
  type CriticalApprovalRequestStatus,
} from '@appmayda/shared/admin';

type RecordAdminAudit = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

export function useAdminApprovalInbox({
  currentAdminEmail,
  onRecordAudit,
}: {
  currentAdminEmail?: string;
  onRecordAudit: RecordAdminAudit;
}) {
  const [approvalRequests, setApprovalRequests] = useState<CriticalApprovalRequest[]>([]);
  const refreshApprovalRequests = useCallback(async () => {
    const storedRequests = await loadApprovalRequests();

    setApprovalRequests(storedRequests);
    return storedRequests;
  }, []);

  useEffect(() => {
    let isMounted = true;

    loadApprovalRequests()
      .then((storedRequests) => {
        if (isMounted) {
          setApprovalRequests(storedRequests);
        }
      })
      .catch(() => undefined);

    return () => {
      isMounted = false;
    };
  }, []);

  const recordApprovalRequest = useCallback(
    async (request: CriticalApprovalRequest) => {
      const savedRequests = await saveApprovalRequest(request, approvalRequests);
      setApprovalRequests(savedRequests);
    },
    [approvalRequests],
  );

  const resolveApprovalRequest = useCallback(
    async (requestId: string, status: Extract<CriticalApprovalRequestStatus, 'approved' | 'rejected'>) => {
      const request = approvalRequests.find((item) => item.id === requestId);

      if (!request) {
        return;
      }

      const actorEmail = currentAdminEmail ?? 'owner-local';
      const savedRequests = await resolveApprovalRequestWithRpc({
        actorEmail,
        currentRequests: approvalRequests,
        request,
        status,
      });
      setApprovalRequests(savedRequests);
      await onRecordAudit(
        status === 'approved' ? 'approval_request_approved' : 'approval_request_rejected',
        request.requirement.action === 'product_archive' ? 'product' : 'report',
        request.targetId,
        `${request.requirement.title}: ${request.requirement.detail}`,
        'high',
        {
          approval_request_id: request.id,
          approval_status: status,
          evidence: request.evidence ?? null,
          requested_by: request.requestedBy,
        },
      );
    },
    [approvalRequests, currentAdminEmail, onRecordAudit],
  );

  return {
    approvalRequests,
    recordApprovalRequest,
    refreshApprovalRequests,
    resolveApprovalRequest,
  };
}
