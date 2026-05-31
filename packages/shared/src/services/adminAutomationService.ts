import {
  evaluateOperationalRules,
  type OperationalRuleDefinition,
  type OperationalRuleEvent,
} from '../utils/operationalRulesEngine';
import {
  createCatalogVersionEvent,
  type CatalogVersionEvent,
} from '../utils/catalogVersioning';
import type { Product } from '../types/shop';
import type { AdminOrder } from './adminOrderService';
import {
  buildBankPaymentReconciliationReport,
  type BankPaymentTransaction,
} from '../utils/bankPaymentReconciliation';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const OPERATIONAL_RULES_STORAGE_KEY = '@appmayda/admin-operational-rules';
const OPERATIONAL_RULE_EVENTS_STORAGE_KEY = '@appmayda/admin-operational-rule-events';
const CATALOG_VERSION_EVENTS_STORAGE_KEY = '@appmayda/catalog-version-events';
const BANK_PAYMENT_TRANSACTIONS_STORAGE_KEY = '@appmayda/bank-payment-transactions';

type OperationalRuleRow = {
  action_type: OperationalRuleDefinition['actionType'];
  condition: OperationalRuleDefinition['condition'];
  cooldown_minutes?: number | null;
  enabled: boolean;
  id: string;
  name: string;
  severity: OperationalRuleDefinition['severity'];
  store_id?: string | null;
};

type OperationalRuleEventRow = {
  action_type: OperationalRuleEvent['actionType'];
  detail: string;
  entity_id: string;
  entity_type: OperationalRuleEvent['entityType'];
  id: string;
  metadata?: Record<string, unknown> | null;
  rule_id: string;
  severity: OperationalRuleEvent['severity'];
  store_id: string;
  title: string;
  triggered_at: string;
};

type BankPaymentTransactionRow = {
  amount: number;
  id: string;
  imported_at: string;
  method: BankPaymentTransaction['method'];
  occurred_at: string;
  operation_number?: string | null;
  phone?: string | null;
  raw_description?: string | null;
  store_id?: string | null;
};

const fromOperationalRuleRow = (row: OperationalRuleRow): OperationalRuleDefinition => ({
  actionType: row.action_type,
  condition: row.condition,
  cooldownMinutes: row.cooldown_minutes ?? undefined,
  enabled: row.enabled,
  id: row.id,
  name: row.name,
  severity: row.severity,
  storeId: row.store_id ?? undefined,
});

const toOperationalRuleRow = (rule: OperationalRuleDefinition): OperationalRuleRow => ({
  action_type: rule.actionType,
  condition: rule.condition,
  cooldown_minutes: rule.cooldownMinutes ?? null,
  enabled: rule.enabled,
  id: rule.id,
  name: rule.name,
  severity: rule.severity,
  store_id: rule.storeId ?? null,
});

const fromOperationalRuleEventRow = (row: OperationalRuleEventRow): OperationalRuleEvent => ({
  actionType: row.action_type,
  detail: row.detail,
  entityId: row.entity_id,
  entityType: row.entity_type,
  id: row.id,
  metadata: row.metadata ?? {},
  ruleId: row.rule_id,
  severity: row.severity,
  storeId: row.store_id,
  title: row.title,
  triggeredAt: row.triggered_at,
});

const fromBankPaymentTransactionRow = (row: BankPaymentTransactionRow): BankPaymentTransaction => ({
  amount: Number(row.amount),
  id: row.id,
  importedAt: row.imported_at,
  method: row.method,
  occurredAt: row.occurred_at,
  operationNumber: row.operation_number ?? undefined,
  phone: row.phone ?? undefined,
  rawDescription: row.raw_description ?? undefined,
  storeId: row.store_id ?? undefined,
});

const toBankPaymentTransactionRow = (transaction: BankPaymentTransaction): BankPaymentTransactionRow => ({
  amount: transaction.amount,
  id: transaction.id,
  imported_at: transaction.importedAt,
  method: transaction.method,
  occurred_at: transaction.occurredAt,
  operation_number: transaction.operationNumber ?? null,
  phone: transaction.phone ?? null,
  raw_description: transaction.rawDescription ?? null,
  store_id: transaction.storeId ?? null,
});

export const loadAdminOperationalRules = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<OperationalRuleRow[]>(
        'admin_operational_rules?select=*&order=created_at.asc',
      );
      const rules = rows.map(fromOperationalRuleRow);
      await writeJsonStorage(OPERATIONAL_RULES_STORAGE_KEY, rules).catch(() => undefined);
      return rules;
    } catch {
      // Local rules keep automation testable before the migration reaches Supabase.
    }
  }

  return readJsonStorage<OperationalRuleDefinition[]>(OPERATIONAL_RULES_STORAGE_KEY, []);
};

export const saveAdminOperationalRule = async (rule: OperationalRuleDefinition) => {
  const rules = await loadAdminOperationalRules();
  const nextRules = [rule, ...rules.filter((currentRule) => currentRule.id !== rule.id)];

  await writeJsonStorage(OPERATIONAL_RULES_STORAGE_KEY, nextRules);

  if (isSupabaseConfigured()) {
    await supabaseFetch('admin_operational_rules?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: toOperationalRuleRow(rule),
    }).catch(() => undefined);
  }

  return rule;
};

export const evaluateAdminOperationalRules = async ({
  orders,
  products,
}: {
  orders: AdminOrder[];
  products: Product[];
}) => {
  const [rules, recentEvents] = await Promise.all([
    loadAdminOperationalRules(),
    readJsonStorage<OperationalRuleEvent[]>(OPERATIONAL_RULE_EVENTS_STORAGE_KEY, []),
  ]);

  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<OperationalRuleEventRow[]>('rpc/evaluate_admin_operational_rules', {
        method: 'POST',
        body: {},
      });
      const remoteEvents = rows.map(fromOperationalRuleEventRow);
      await writeJsonStorage(OPERATIONAL_RULE_EVENTS_STORAGE_KEY, remoteEvents).catch(() => undefined);

      return {
        events: remoteEvents,
        generatedAt: new Date().toISOString(),
        summary: {
          approvalRequestCount: remoteEvents.filter((event) => event.actionType === 'request_approval').length,
          criticalCount: remoteEvents.filter((event) => event.severity === 'critical').length,
          eventCount: remoteEvents.length,
          purchaseSuggestionCount: remoteEvents.filter((event) => event.actionType === 'suggest_purchase').length,
          ruleCount: rules.filter((rule) => rule.enabled).length,
        },
      };
    } catch {
      // Fall through to the deterministic local evaluator.
    }
  }

  const report = evaluateOperationalRules({ orders, products, recentEvents, rules });
  await writeJsonStorage(OPERATIONAL_RULE_EVENTS_STORAGE_KEY, report.events).catch(() => undefined);
  return report;
};

export const recordCatalogVersionChange = async ({
  actorEmail,
  beforeProduct,
  product,
  reason,
}: {
  actorEmail: string;
  beforeProduct?: Product;
  product: Product;
  reason?: string;
}) => {
  const event = createCatalogVersionEvent({ actorEmail, beforeProduct, product, reason });
  const events = await readJsonStorage<CatalogVersionEvent[]>(CATALOG_VERSION_EVENTS_STORAGE_KEY, []);
  const nextEvents = [event, ...events.filter((currentEvent) => currentEvent.id !== event.id)].slice(0, 500);

  await writeJsonStorage(CATALOG_VERSION_EVENTS_STORAGE_KEY, nextEvents);

  if (isSupabaseConfigured()) {
    await supabaseFetch('catalog_version_events?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: {
        actor_email: event.actorEmail,
        after_data: event.afterData,
        before_data: event.beforeData,
        changed_fields: event.changedFields,
        created_at: event.createdAt,
        id: event.id,
        product_id: event.productId,
        product_name: event.productName,
        reason: event.reason,
        store_id: event.storeId,
        valid_from: event.validFrom,
        valid_to: event.validTo ?? null,
      },
    }).catch(() => undefined);
  }

  return event;
};

export const loadBankPaymentTransactions = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<BankPaymentTransactionRow[]>('bank_payment_transactions?select=*&order=occurred_at.desc&limit=500');
      const transactions = rows.map(fromBankPaymentTransactionRow);
      await writeJsonStorage(BANK_PAYMENT_TRANSACTIONS_STORAGE_KEY, transactions).catch(() => undefined);
      return transactions;
    } catch {
      // Local imports let payment reconciliation work while offline.
    }
  }

  return readJsonStorage<BankPaymentTransaction[]>(BANK_PAYMENT_TRANSACTIONS_STORAGE_KEY, []);
};

export const saveBankPaymentTransactions = async (transactions: BankPaymentTransaction[]) => {
  await writeJsonStorage(BANK_PAYMENT_TRANSACTIONS_STORAGE_KEY, transactions);

  if (isSupabaseConfigured()) {
    await Promise.all(transactions.map((transaction) =>
      supabaseFetch('bank_payment_transactions?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: toBankPaymentTransactionRow(transaction),
      }).catch(() => undefined),
    ));
  }

  return transactions;
};

export const reconcileBankPaymentTransactions = async (orders: AdminOrder[]) => {
  const transactions = await loadBankPaymentTransactions();

  return buildBankPaymentReconciliationReport({ orders, transactions });
};
