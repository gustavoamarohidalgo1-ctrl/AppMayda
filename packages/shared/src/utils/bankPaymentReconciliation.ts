import type { AdminOrder } from '../services/adminOrderService';
import type { PaymentMethod } from '../types/shop';
import { normalizeStoreId } from './multiStore';

export type BankPaymentMethod = Extract<PaymentMethod, 'Plin' | 'Yape'>;

export type BankPaymentTransaction = {
  amount: number;
  id: string;
  importedAt: string;
  method: BankPaymentMethod;
  occurredAt: string;
  operationNumber?: string;
  phone?: string;
  rawDescription?: string;
  storeId?: string;
};

export type BankPaymentMatchStatus = 'ambiguous' | 'amount_mismatch' | 'duplicate' | 'matched' | 'unmatched';

export type BankPaymentMatch = {
  confidence: number;
  detail: string;
  expectedAmount?: number;
  orderId?: string;
  receivedAmount: number;
  status: BankPaymentMatchStatus;
  transactionId: string;
};

export type BankPaymentReconciliationReport = {
  matches: BankPaymentMatch[];
  summary: {
    ambiguousCount: number;
    matchedAmount: number;
    matchedCount: number;
    mismatchCount: number;
    totalAmount: number;
    transactionCount: number;
    unmatchedCount: number;
  };
};

const normalizeReference = (value?: string) =>
  value
    ?.trim()
    .toLowerCase()
    .replace(/\s+/g, '') ?? '';

const normalizePhone = (value?: string) => value?.replace(/\D/g, '') ?? '';

const isDigitalOrder = (order: AdminOrder): order is AdminOrder & { paymentMethod: BankPaymentMethod } =>
  order.paymentMethod === 'Yape' || order.paymentMethod === 'Plin';

const amountMatches = (received: number, expected: number, tolerance: number) =>
  Math.abs(received - expected) <= tolerance;

const createMatch = ({
  detail,
  order,
  status,
  transaction,
}: {
  detail: string;
  order?: AdminOrder;
  status: BankPaymentMatchStatus;
  transaction: BankPaymentTransaction;
}): BankPaymentMatch => {
  const confidence =
    status === 'matched'
      ? 1
      : status === 'amount_mismatch'
        ? 0.7
        : status === 'ambiguous'
          ? 0.45
          : 0;

  return {
    confidence,
    detail,
    expectedAmount: order?.total,
    orderId: order?.id,
    receivedAmount: transaction.amount,
    status,
    transactionId: transaction.id,
  };
};

export const buildBankPaymentReconciliationReport = ({
  amountTolerance = 0.01,
  orders,
  transactions,
}: {
  amountTolerance?: number;
  orders: AdminOrder[];
  transactions: BankPaymentTransaction[];
}): BankPaymentReconciliationReport => {
  const digitalOrders = orders.filter(isDigitalOrder);
  const transactionsByReference = transactions.reduce<Map<string, BankPaymentTransaction[]>>((groups, transaction) => {
    const reference = normalizeReference(transaction.operationNumber);

    if (reference) {
      groups.set(`${normalizeStoreId(transaction.storeId)}:${transaction.method}:${reference}`, [
        ...(groups.get(`${normalizeStoreId(transaction.storeId)}:${transaction.method}:${reference}`) ?? []),
        transaction,
      ]);
    }

    return groups;
  }, new Map());
  const matches = transactions.map<BankPaymentMatch>((transaction) => {
    const operationKey = `${normalizeStoreId(transaction.storeId)}:${transaction.method}:${normalizeReference(transaction.operationNumber)}`;
    const duplicateTransactions = transactionsByReference.get(operationKey) ?? [];

    if (operationKey.endsWith(':') || !transaction.operationNumber) {
      const phone = normalizePhone(transaction.phone);
      const phoneCandidates = digitalOrders.filter((order) =>
        order.paymentMethod === transaction.method &&
        normalizePhone(order.customerPhone) === phone &&
        amountMatches(transaction.amount, order.total, amountTolerance),
      );

      if (phoneCandidates.length === 1) {
        return createMatch({
          detail: 'Coincidencia por telefono, metodo y monto.',
          order: phoneCandidates[0],
          status: 'matched',
          transaction,
        });
      }

      return createMatch({
        detail: phoneCandidates.length > 1 ? 'Varias ordenes coinciden por telefono y monto.' : 'No hay operacion ni coincidencia suficiente.',
        status: phoneCandidates.length > 1 ? 'ambiguous' : 'unmatched',
        transaction,
      });
    }

    if (duplicateTransactions.length > 1) {
      return createMatch({
        detail: 'La misma operacion aparece mas de una vez en el extracto.',
        status: 'duplicate',
        transaction,
      });
    }

    const orderCandidates = digitalOrders.filter((order) =>
      order.paymentMethod === transaction.method &&
      normalizeReference(order.paymentOperationNumber) === normalizeReference(transaction.operationNumber),
    );

    if (orderCandidates.length === 0) {
      return createMatch({
        detail: 'Operacion importada sin pedido asociado.',
        status: 'unmatched',
        transaction,
      });
    }

    if (orderCandidates.length > 1) {
      return createMatch({
        detail: 'La operacion coincide con mas de un pedido.',
        status: 'ambiguous',
        transaction,
      });
    }

    const order = orderCandidates[0];
    const matched = amountMatches(transaction.amount, order.total, amountTolerance);

    return createMatch({
      detail: matched ? 'Operacion, metodo y monto coinciden.' : 'Operacion coincide, pero el monto difiere.',
      order,
      status: matched ? 'matched' : 'amount_mismatch',
      transaction,
    });
  });

  return {
    matches,
    summary: {
      ambiguousCount: matches.filter((match) => match.status === 'ambiguous').length,
      matchedAmount: matches.filter((match) => match.status === 'matched').reduce((total, match) => total + match.receivedAmount, 0),
      matchedCount: matches.filter((match) => match.status === 'matched').length,
      mismatchCount: matches.filter((match) => match.status === 'amount_mismatch' || match.status === 'duplicate').length,
      totalAmount: transactions.reduce((total, transaction) => total + transaction.amount, 0),
      transactionCount: transactions.length,
      unmatchedCount: matches.filter((match) => match.status === 'unmatched').length,
    },
  };
};
