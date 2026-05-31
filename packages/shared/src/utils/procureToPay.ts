import type { PurchaseEntry } from './purchasePlanning';
import { normalizePurchaseEntry, sortPurchaseEntries } from './purchasePlanning';

export type ProcureToPayStage =
  | 'approval'
  | 'payment'
  | 'purchase_order'
  | 'receiving'
  | 'return_credit'
  | 'supplier_invoice'
  | 'variance';

export type ProcureToPayRisk = 'green' | 'red' | 'yellow';

export type ProcureToPayLine = {
  amount: number;
  creditNoteAmount: number;
  detail: string;
  id: string;
  nextAction: string;
  paidAmount: number;
  purchaseId: string;
  receivedQuantity: number;
  remainingAmount: number;
  requestedQuantity: number;
  returnQuantity: number;
  risk: ProcureToPayRisk;
  stage: ProcureToPayStage;
  supplierInvoiceNumber?: string;
  supplierName: string;
  title: string;
  varianceAmount: number;
};

export type ProcureToPayReport = {
  lines: ProcureToPayLine[];
  summary: {
    approvalPendingCount: number;
    completedCount: number;
    creditNoteAmount: number;
    invoiceMissingCount: number;
    paymentPendingAmount: number;
    purchaseOrderCount: number;
    receivingPendingCount: number;
    returnCreditCount: number;
    varianceCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getEntryAmount = (entry: PurchaseEntry) => roundMoney(entry.quantity * entry.unitCost);

const getInvoiceVariance = (entry: PurchaseEntry, amount: number) =>
  roundMoney((entry.supplierInvoiceAmount ?? amount) - amount);

const getRemainingAmount = (entry: PurchaseEntry, amount: number) =>
  roundMoney(Math.max(0, amount - (entry.paidAmount ?? 0) - (entry.creditNoteAmount ?? 0)));

const getProcureToPayStage = (
  entry: PurchaseEntry,
  amount: number,
  approvalThreshold: number,
): Pick<ProcureToPayLine, 'detail' | 'nextAction' | 'risk' | 'stage' | 'title'> => {
  const receivedQuantity = entry.receivedQuantity ?? (entry.status === 'received' ? entry.quantity : 0);
  const invoiceVariance = getInvoiceVariance(entry, amount);
  const remainingAmount = getRemainingAmount(entry, amount);

  if (amount >= approvalThreshold && entry.approvalStatus !== 'approved') {
    return {
      detail: `${entry.supplierName} · ${entry.quantity} und. · requiere aprobacion`,
      nextAction: 'Aprobar compra antes de comprometer caja.',
      risk: 'red',
      stage: 'approval',
      title: 'Aprobacion pendiente',
    };
  }

  if (entry.status === 'pending') {
    return {
      detail: `${entry.supplierName} · vence ${entry.expectedAt ?? 'sin fecha'}`,
      nextAction: 'Confirmar orden de compra y fecha de entrega.',
      risk: 'yellow',
      stage: 'purchase_order',
      title: 'Orden de compra abierta',
    };
  }

  if (receivedQuantity < entry.quantity) {
    return {
      detail: `recibido ${receivedQuantity}/${entry.quantity} und.`,
      nextAction: 'Cerrar recepcion parcial o reclamar faltante.',
      risk: 'yellow',
      stage: 'receiving',
      title: 'Recepcion parcial',
    };
  }

  if (!entry.supplierInvoiceNumber) {
    return {
      detail: `${entry.supplierName} · ${entry.productName}`,
      nextAction: 'Registrar factura del proveedor.',
      risk: 'yellow',
      stage: 'supplier_invoice',
      title: 'Factura proveedor faltante',
    };
  }

  if (Math.abs(invoiceVariance) >= 0.01 || entry.supplierInvoiceStatus === 'observed') {
    return {
      detail: `diferencia ${roundMoney(invoiceVariance)}`,
      nextAction: 'Conciliar factura contra orden y recepcion.',
      risk: 'red',
      stage: 'variance',
      title: 'Diferencia con proveedor',
    };
  }

  if ((entry.returnQuantity ?? 0) > 0 || (entry.creditNoteAmount ?? 0) > 0) {
    return {
      detail: `devolucion ${entry.returnQuantity ?? 0} und. · credito ${roundMoney(entry.creditNoteAmount ?? 0)}`,
      nextAction: 'Validar nota de credito y saldo final.',
      risk: 'yellow',
      stage: 'return_credit',
      title: 'Devolucion o nota de credito',
    };
  }

  if (remainingAmount > 0) {
    return {
      detail: `saldo ${roundMoney(remainingAmount)}`,
      nextAction: 'Programar pago o completar pago parcial.',
      risk: 'yellow',
      stage: 'payment',
      title: 'Pago proveedor pendiente',
    };
  }

  return {
    detail: `${entry.supplierName} · ciclo cerrado`,
    nextAction: 'Sin accion pendiente.',
    risk: 'green',
    stage: 'payment',
    title: 'Proveedor pagado',
  };
};

export const buildProcureToPayReport = (
  entries: PurchaseEntry[],
  {
    approvalThreshold = 500,
  }: {
    approvalThreshold?: number;
  } = {},
): ProcureToPayReport => {
  const lines = sortPurchaseEntries(entries.map(normalizePurchaseEntry)).map<ProcureToPayLine>((entry) => {
    const amount = getEntryAmount(entry);
    const receivedQuantity = entry.receivedQuantity ?? (entry.status === 'received' ? entry.quantity : 0);
    const remainingAmount = getRemainingAmount(entry, amount);
    const varianceAmount = getInvoiceVariance(entry, amount);
    const stage = getProcureToPayStage(entry, amount, approvalThreshold);

    return {
      amount,
      creditNoteAmount: roundMoney(entry.creditNoteAmount ?? 0),
      detail: stage.detail,
      id: `p2p-${entry.id}`,
      nextAction: stage.nextAction,
      paidAmount: roundMoney(entry.paidAmount ?? 0),
      purchaseId: entry.id,
      receivedQuantity,
      remainingAmount,
      requestedQuantity: entry.quantity,
      returnQuantity: entry.returnQuantity ?? 0,
      risk: stage.risk,
      stage: stage.stage,
      supplierInvoiceNumber: entry.supplierInvoiceNumber,
      supplierName: entry.supplierName,
      title: stage.title,
      varianceAmount,
    };
  });

  return {
    lines,
    summary: {
      approvalPendingCount: lines.filter((line) => line.stage === 'approval').length,
      completedCount: lines.filter((line) => line.risk === 'green').length,
      creditNoteAmount: roundMoney(lines.reduce((total, line) => total + line.creditNoteAmount, 0)),
      invoiceMissingCount: lines.filter((line) => line.stage === 'supplier_invoice').length,
      paymentPendingAmount: roundMoney(lines.reduce((total, line) => total + line.remainingAmount, 0)),
      purchaseOrderCount: lines.length,
      receivingPendingCount: lines.filter((line) => line.stage === 'purchase_order' || line.stage === 'receiving').length,
      returnCreditCount: lines.filter((line) => line.stage === 'return_credit').length,
      varianceCount: lines.filter((line) => line.stage === 'variance').length,
    },
  };
};
