import {
  createCashClosureRpcBody,
  type AdminRpcRequestOptions,
} from '../utils/adminRpcSync';
import { createProductPatchRpcBody, toSupabaseProductRow, type ProductPatch } from '../utils/productSync';
import {
  isOutboxConflictError,
  markOutboxAttemptFailed,
  markOutboxAttemptStarted,
  markOutboxConflict,
  recoverStaleSyncingEntries,
  sortOutboxEntriesForAttempt,
  summarizeOutboxEntries,
  type OutboxEntry,
} from '../utils/outbox';
import { getReadableSyncError } from '../utils/syncCenter';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { loadOutboxEntries, saveOutboxEntries } from './outboxService';
import {
  loadSavedOrders,
  markCustomerOrderCreateSynced,
  markOrderPaymentProofUploaded,
  type CustomerOrderCreateRpcResponse,
} from './orderService';
import {
  attachCustomerPaymentProof,
  uploadPaymentProofImage,
  type QueuedPaymentProofUploadPayload,
} from './paymentProofService';
import { appendSyncEvent } from './syncCenterService';

type OutboxExecutorResult = {
  attempted: number;
  conflict: number;
  failed: number;
  synced: number;
};

type SupabaseRpcFetch = (path: string, options?: AdminRpcRequestOptions) => Promise<unknown>;

const inFlightOutboxEntryIds = new Set<string>();

const asRecord = (payload: unknown): Record<string, unknown> =>
  payload && typeof payload === 'object' && !Array.isArray(payload) ? payload as Record<string, unknown> : {};

const executeOutboxEntry = async (entry: OutboxEntry, rpcFetch: SupabaseRpcFetch = supabaseFetch) => {
  const payload = asRecord(entry.payload);

  if (entry.actionType === 'customer_order_create') {
    const remoteOrders = await rpcFetch('rpc/create_customer_order', {
      method: 'POST',
      body: {
        order_input: payload,
      },
    });
    await markCustomerOrderCreateSynced({
      orderId: entry.entityId,
      remoteOrders: remoteOrders as CustomerOrderCreateRpcResponse,
    });
    return;
  }

  if (entry.actionType === 'customer_payment_proof_upload') {
    const proofPayload = payload as QueuedPaymentProofUploadPayload;
    const orderId = String(proofPayload.orderId ?? entry.entityId);
    const customerPhone =
      typeof proofPayload.customerPhone === 'string' && proofPayload.customerPhone.trim()
        ? proofPayload.customerPhone
        : (await loadSavedOrders()).find((order) => order.id === orderId)?.customer.phone ?? '';

    if (!customerPhone) {
      throw new Error('payment_proof_customer_phone_required');
    }

    const remotePath = await uploadPaymentProofImage({
      customerPhone,
      fileName: proofPayload.fileName,
      idempotencyKey: proofPayload.idempotencyKey,
      mimeType: proofPayload.mimeType,
      orderId,
      uri: proofPayload.localUri,
    });

    await attachCustomerPaymentProof({
      orderId,
      phone: customerPhone,
      remotePath,
      submittedAt: proofPayload.submittedAt ?? new Date().toISOString(),
    });
    await markOrderPaymentProofUploaded({
      orderId,
      remoteUrl: remotePath,
      submittedAt: proofPayload.submittedAt,
    }).catch(() => undefined);
    return;
  }

  if (entry.actionType === 'admin_cash_close') {
    await rpcFetch('rpc/close_cash_day', {
      method: 'POST',
      body: createCashClosureRpcBody({
        ...payload,
        clientActionId: payload.clientActionId ?? entry.id,
      } as Parameters<typeof createCashClosureRpcBody>[0]),
    });
    return;
  }

  if (entry.actionType === 'admin_customer_note') {
    await rpcFetch('customer_profiles?on_conflict=phone', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: {
        display_name: payload.displayName ?? null,
        last_contacted_at: payload.lastContactedAt ?? null,
        note: payload.note ?? null,
        phone: payload.phone,
        updated_at: payload.updatedAt,
      },
    });
    return;
  }

  if (entry.actionType === 'admin_purchase_entry') {
    await rpcFetch('rpc/record_purchase_restock', {
      method: 'POST',
      body: {
        purchase_input: {
          client_action_id: payload.clientActionId ?? payload.id,
          created_at: payload.createdAt,
          id: payload.id,
          note: payload.note ?? null,
          product_id: payload.productId,
          product_name: payload.productName,
          quantity: payload.quantity,
          supplier_name: payload.supplierName,
          unit_cost: payload.unitCost,
        },
      },
    });
    return;
  }

  if (entry.actionType === 'admin_product_patch') {
    await rpcFetch('rpc/update_product_patch', {
      method: 'POST',
      body: createProductPatchRpcBody({
        expectedUpdatedAt: typeof payload.expectedUpdatedAt === 'string' ? payload.expectedUpdatedAt : undefined,
        patch: (payload.patch ?? {}) as ProductPatch,
        productId: String(payload.productId ?? entry.entityId),
      }),
    });
    return;
  }

  if (entry.actionType === 'admin_product_upsert') {
    await rpcFetch('products?on_conflict=id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: toSupabaseProductRow(payload as Parameters<typeof toSupabaseProductRow>[0]),
    });
    return;
  }

  if (entry.actionType === 'admin_stock_adjustment') {
    await rpcFetch('rpc/adjust_stock', {
      method: 'POST',
      body: {
        client_action_id_input: payload.clientActionId,
        product_id_input: payload.productId,
        quantity_delta: payload.quantityDelta,
        reason_input: payload.reason,
      },
    });
    return;
  }

  if (entry.actionType === 'admin_order_status_change') {
    const status = String(payload.status ?? '');

    await rpcFetch(status === 'cancelled' ? 'rpc/cancel_order' : 'rpc/change_order_status', {
      method: 'POST',
      body: status === 'cancelled'
        ? {
            client_action_id_input: payload.clientActionId,
            order_id_input: payload.orderId,
          }
        : {
            client_action_id_input: payload.clientActionId,
            order_id_input: payload.orderId,
            status_input: status,
          },
    });
    return;
  }

  if (entry.actionType === 'admin_payment_status_change') {
    await rpcFetch('rpc/change_order_payment_status', {
      method: 'POST',
      body: {
        client_action_id_input: payload.clientActionId,
        note_input: payload.note ?? '',
        order_id_input: payload.orderId,
        payment_status_input: payload.paymentStatus,
      },
    });
    return;
  }

  if (entry.actionType === 'admin_courier_assignment') {
    await rpcFetch('rpc/assign_courier', {
      method: 'POST',
      body: {
        client_action_id_input: payload.clientActionId,
        courier_email_input: payload.courierEmail ?? '',
        order_id_input: payload.orderId,
      },
    });
  }
};

export const processOutboxQueue = async (limit = 12): Promise<OutboxExecutorResult & { summary: ReturnType<typeof summarizeOutboxEntries> }> => {
  const emptyResult: OutboxExecutorResult = {
    attempted: 0,
    conflict: 0,
    failed: 0,
    synced: 0,
  };

  let entries = await loadOutboxEntries();
  const recoveredEntries = recoverStaleSyncingEntries(entries);

  if (JSON.stringify(recoveredEntries) !== JSON.stringify(entries)) {
    entries = recoveredEntries;
    await saveOutboxEntries(entries);
  }

  if (!isSupabaseConfigured()) {
    return {
      ...emptyResult,
      summary: summarizeOutboxEntries(entries),
    };
  }

  const readyEntries = sortOutboxEntriesForAttempt(entries)
    .filter(
      (entry) =>
        entry.actionType !== 'customer_payment_proof_upload' ||
        !entries.some(
          (candidate) =>
            candidate.actionType === 'customer_order_create' &&
            candidate.entityId === entry.entityId &&
            candidate.status !== 'synced',
        ),
    )
    .filter((entry) => !inFlightOutboxEntryIds.has(entry.id))
    .slice(0, limit);
  const result: OutboxExecutorResult = {
    ...emptyResult,
    attempted: readyEntries.length,
  };

  for (const entry of readyEntries) {
    if (inFlightOutboxEntryIds.has(entry.id)) {
      continue;
    }

    inFlightOutboxEntryIds.add(entry.id);

    try {
      entries = entries.map((currentEntry) =>
        currentEntry.id === entry.id ? markOutboxAttemptStarted(currentEntry) : currentEntry,
      );
      await saveOutboxEntries(entries);

      try {
        await executeOutboxEntry(entry);
        entries = entries.filter((currentEntry) => currentEntry.id !== entry.id);
        await saveOutboxEntries(entries);
        result.synced += 1;
        await appendSyncEvent({
          domain: entry.actionType.startsWith('customer_') ? 'customer-orders' : 'admin-orders',
          entityId: entry.entityId,
          level: 'success',
          message: `Outbox sincronizo ${entry.actionType}.`,
        }).catch(() => undefined);
      } catch (error) {
        const readableError = getReadableSyncError(error);
        const isConflict = isOutboxConflictError(readableError);
        entries = entries.map((currentEntry) =>
          currentEntry.id === entry.id
            ? isConflict
              ? markOutboxConflict(currentEntry, readableError)
              : markOutboxAttemptFailed(currentEntry, readableError)
            : currentEntry,
        );
        await saveOutboxEntries(entries);

        if (isConflict) {
          result.conflict += 1;
        } else {
          result.failed += 1;
        }

        await appendSyncEvent({
          detail: readableError,
          domain: entry.actionType.startsWith('customer_') ? 'customer-orders' : 'admin-orders',
          entityId: entry.entityId,
          level: isConflict ? 'error' : 'warning',
          message: `Outbox no pudo sincronizar ${entry.actionType}.`,
        }).catch(() => undefined);
      }
    } finally {
      inFlightOutboxEntryIds.delete(entry.id);
    }
  }

  return {
    ...result,
    summary: summarizeOutboxEntries(entries),
  };
};
