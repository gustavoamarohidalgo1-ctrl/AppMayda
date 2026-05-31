import { readJsonStorage, writeJsonStorage } from './storageService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import {
  approveCriticalApprovalRequest,
  rejectCriticalApprovalRequest,
  type CriticalApprovalRequest,
  type CriticalApprovalRequestStatus,
  type CriticalApprovalRequirement,
} from '../utils/approvalWorkflow';

export const ADMIN_APPROVAL_REQUESTS_KEY = '@appmayda/admin-critical-approvals';
const MAX_APPROVAL_REQUESTS = 100;

type ApprovalRequestRow = {
  action: string;
  approved_at?: string | null;
  approved_by?: string | null;
  created_at: string;
  detail?: string | null;
  evidence?: CriticalApprovalRequest['evidence'] | null;
  id: string;
  reason: string;
  rejected_at?: string | null;
  rejected_by?: string | null;
  requested_by: string;
  requested_role: string;
  requirement: CriticalApprovalRequirement;
  status: CriticalApprovalRequestStatus;
  target_id: string;
  title?: string | null;
  updated_at?: string | null;
};

export const sortApprovalRequests = (requests: CriticalApprovalRequest[]) =>
  [...requests].sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));

const normalizeApprovalRequestRow = (row: ApprovalRequestRow): CriticalApprovalRequest => ({
  approvedAt: row.approved_at ?? undefined,
  approvedBy: row.approved_by ?? undefined,
  createdAt: row.created_at,
  evidence: row.evidence ?? undefined,
  id: row.id,
  reason: row.reason,
  rejectedAt: row.rejected_at ?? undefined,
  rejectedBy: row.rejected_by ?? undefined,
  requestedBy: row.requested_by,
  requestedRole: row.requested_role,
  requirement: row.requirement,
  status: row.status,
  targetId: row.target_id,
});

const createApprovalRequestRow = (request: CriticalApprovalRequest): ApprovalRequestRow => ({
  action: request.requirement.action,
  approved_at: request.approvedAt ?? null,
  approved_by: request.approvedBy ?? null,
  created_at: request.createdAt,
  detail: request.requirement.detail,
  evidence: request.evidence ?? {},
  id: request.id,
  reason: request.reason,
  rejected_at: request.rejectedAt ?? null,
  rejected_by: request.rejectedBy ?? null,
  requested_by: request.requestedBy,
  requested_role: request.requestedRole,
  requirement: request.requirement,
  status: request.status,
  target_id: request.targetId,
  title: request.requirement.title,
});

const mergeApprovalRequests = (localRequests: CriticalApprovalRequest[], remoteRequests: CriticalApprovalRequest[]) => {
  const byId = new Map<string, CriticalApprovalRequest>();

  [...localRequests, ...remoteRequests].forEach((request) => {
    const current = byId.get(request.id);

    if (!current || Date.parse(request.createdAt) >= Date.parse(current.createdAt)) {
      byId.set(request.id, request);
    }
  });

  return sortApprovalRequests([...byId.values()]).slice(0, MAX_APPROVAL_REQUESTS);
};

export const loadApprovalRequests = async () => {
  const localRequests = sortApprovalRequests(
    await readJsonStorage<CriticalApprovalRequest[]>(ADMIN_APPROVAL_REQUESTS_KEY, []),
  ).slice(0, MAX_APPROVAL_REQUESTS);

  if (!isSupabaseConfigured()) {
    return localRequests;
  }

  try {
    const rows = await supabaseFetch<ApprovalRequestRow[]>(
      'approval_requests?select=*&order=created_at.desc&limit=100',
    );
    const mergedRequests = mergeApprovalRequests(localRequests, rows.map(normalizeApprovalRequestRow));
    await writeJsonStorage(ADMIN_APPROVAL_REQUESTS_KEY, mergedRequests).catch(() => undefined);
    return mergedRequests;
  } catch {
    return localRequests;
  }
};

export const saveApprovalRequests = async (requests: CriticalApprovalRequest[]) => {
  const sortedRequests = sortApprovalRequests(requests).slice(0, MAX_APPROVAL_REQUESTS);
  await writeJsonStorage(ADMIN_APPROVAL_REQUESTS_KEY, sortedRequests);

  if (!isSupabaseConfigured()) {
    return sortedRequests;
  }

  await Promise.all(
    sortedRequests.map((request) =>
      supabaseFetch('approval_requests?on_conflict=id', {
        body: createApprovalRequestRow(request),
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        method: 'POST',
      }).catch(() => undefined),
    ),
  );

  return sortedRequests;
};

export const saveApprovalRequest = async (
  request: CriticalApprovalRequest,
  currentRequests: CriticalApprovalRequest[] = [],
) => {
  const nextRequests = mergeApprovalRequests(
    currentRequests.filter((currentRequest) => currentRequest.id !== request.id),
    [request],
  );

  return saveApprovalRequests(nextRequests);
};

export const resolveApprovalRequestWithRpc = async ({
  actorEmail,
  currentRequests,
  request,
  status,
}: {
  actorEmail: string;
  currentRequests: CriticalApprovalRequest[];
  request: CriticalApprovalRequest;
  status: Extract<CriticalApprovalRequestStatus, 'approved' | 'rejected'>;
}) => {
  const localRequest =
    status === 'approved'
      ? approveCriticalApprovalRequest({ approvedBy: actorEmail, request })
      : rejectCriticalApprovalRequest({ rejectedBy: actorEmail, request });

  if (isSupabaseConfigured()) {
    try {
      const response = await supabaseFetch<ApprovalRequestRow[] | ApprovalRequestRow>('rpc/resolve_approval_request', {
        body: {
          actor_email_input: actorEmail,
          request_id_input: request.id,
          status_input: status,
        },
        method: 'POST',
      });
      const remoteRow = Array.isArray(response) ? response[0] : response;
      const remoteRequest = remoteRow ? normalizeApprovalRequestRow(remoteRow) : localRequest;

      return saveApprovalRequest(remoteRequest, currentRequests);
    } catch {
      // Keep local approvals usable offline or while a migration is being applied.
    }
  }

  return saveApprovalRequest(localRequest, currentRequests);
};
