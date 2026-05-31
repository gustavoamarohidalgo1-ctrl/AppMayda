import type { OrderClaim } from '../utils/orderClaims';
import { normalizeStoreId } from '../utils/multiStore';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';

export const ORDER_CLAIMS_STORAGE_KEY = '@appmayda/order-claims';
const MAX_ORDER_CLAIMS = 500;

type OrderClaimRow = {
  assigned_to?: string | null;
  compensation?: OrderClaim['compensation'] | null;
  contact_history?: OrderClaim['contactHistory'] | null;
  created_at: string;
  created_by?: string | null;
  customer_name: string;
  customer_phone: string;
  due_at?: string | null;
  id: string;
  impact: OrderClaim['impact'];
  note?: string | null;
  order_id: string;
  photo_uri?: string | null;
  reason: OrderClaim['reason'];
  resolved_at?: string | null;
  return_refund_workflow?: OrderClaim['returnRefundWorkflow'] | null;
  status: OrderClaim['status'];
  store_id?: string | null;
  total: number;
  updated_at: string;
};

const sortOrderClaims = (claims: OrderClaim[]) =>
  [...claims].sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));

const fromSupabaseOrderClaim = (row: OrderClaimRow): OrderClaim => ({
  assignedTo: row.assigned_to ?? undefined,
  compensation: row.compensation ?? undefined,
  contactHistory: row.contact_history ?? undefined,
  createdAt: row.created_at,
  createdBy: row.created_by ?? undefined,
  customerName: row.customer_name,
  customerPhone: row.customer_phone,
  dueAt: row.due_at ?? undefined,
  id: row.id,
  impact: row.impact,
  note: row.note ?? undefined,
  orderId: row.order_id,
  photoUri: row.photo_uri ?? undefined,
  reason: row.reason,
  resolvedAt: row.resolved_at ?? undefined,
  returnRefundWorkflow: row.return_refund_workflow ?? undefined,
  status: row.status,
  total: Number(row.total ?? 0),
  updatedAt: row.updated_at,
});

const toSupabaseOrderClaim = (claim: OrderClaim, storeId = 'main'): OrderClaimRow => ({
  assigned_to: claim.assignedTo ?? null,
  compensation: claim.compensation ?? null,
  contact_history: claim.contactHistory ?? null,
  created_at: claim.createdAt,
  created_by: claim.createdBy ?? null,
  customer_name: claim.customerName,
  customer_phone: claim.customerPhone,
  due_at: claim.dueAt ?? null,
  id: claim.id,
  impact: claim.impact,
  note: claim.note ?? null,
  order_id: claim.orderId,
  photo_uri: claim.photoUri ?? null,
  reason: claim.reason,
  resolved_at: claim.resolvedAt ?? null,
  return_refund_workflow: claim.returnRefundWorkflow ?? null,
  status: claim.status,
  store_id: normalizeStoreId(storeId),
  total: claim.total,
  updated_at: claim.updatedAt,
});

const mergeOrderClaims = (localClaims: OrderClaim[], remoteClaims: OrderClaim[]) => {
  const byId = new Map<string, OrderClaim>();

  [...localClaims, ...remoteClaims].forEach((claim) => {
    const current = byId.get(claim.id);

    if (!current || Date.parse(claim.updatedAt) >= Date.parse(current.updatedAt)) {
      byId.set(claim.id, claim);
    }
  });

  return sortOrderClaims([...byId.values()]).slice(0, MAX_ORDER_CLAIMS);
};

export const loadOrderClaims = async () => {
  const localClaims = sortOrderClaims(await readJsonStorage<OrderClaim[]>(ORDER_CLAIMS_STORAGE_KEY, []))
    .slice(0, MAX_ORDER_CLAIMS);

  if (!isSupabaseConfigured()) {
    return localClaims;
  }

  try {
    const rows = await supabaseFetch<OrderClaimRow[]>('order_claims?select=*&order=created_at.desc&limit=500');
    const mergedClaims = mergeOrderClaims(localClaims, rows.map(fromSupabaseOrderClaim));
    await writeJsonStorage(ORDER_CLAIMS_STORAGE_KEY, mergedClaims).catch(() => undefined);
    return mergedClaims;
  } catch {
    return localClaims;
  }
};

export const saveOrderClaims = async (claims: OrderClaim[]) => {
  const sortedClaims = sortOrderClaims(claims).slice(0, MAX_ORDER_CLAIMS);

  await writeJsonStorage(ORDER_CLAIMS_STORAGE_KEY, sortedClaims);

  if (!isSupabaseConfigured()) {
    return;
  }

  await Promise.all(
    sortedClaims.map((claim) =>
      supabaseFetch('order_claims?on_conflict=id', {
        body: toSupabaseOrderClaim(claim),
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        method: 'POST',
      }).catch(() => undefined),
    ),
  );
};
