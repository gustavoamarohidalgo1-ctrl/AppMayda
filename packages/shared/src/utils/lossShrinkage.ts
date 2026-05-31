import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import type { OrderClaim } from './orderClaims';
import type { AdvancedOrderQualityReport } from './orderQualityControl';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type LossShrinkageType =
  | 'breakage'
  | 'cash_difference'
  | 'excessive_discount'
  | 'expiration'
  | 'internal_theft_risk'
  | 'preparation_error'
  | 'refund_return'
  | 'stockout';

export type LossShrinkageLine = {
  action: string;
  amount: number;
  evidence: string;
  id: string;
  lossType: LossShrinkageType;
  responsible: string;
  rootCause: string;
  title: string;
};

export type LossShrinkageReport = {
  generatedAt: string;
  lines: LossShrinkageLine[];
  summary: {
    cashLossAmount: number;
    discountLossAmount: number;
    lossTypeCount: number;
    operationalLossAmount: number;
    stockLossAmount: number;
    totalLossAmount: number;
    topRootCause?: string;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getOrderSubtotal = (order: AdminOrder) =>
  order.subtotal ?? order.items.reduce((total, item) => total + item.price * item.quantity, 0);

const addLine = (lines: LossShrinkageLine[], line: Omit<LossShrinkageLine, 'amount'> & { amount: number }) => {
  if (line.amount <= 0) {
    return;
  }

  lines.push({
    ...line,
    amount: roundMoney(line.amount),
  });
};

export const buildLossShrinkageReport = ({
  cashClosurePreview,
  claims,
  orderQualityReport,
  orders,
  paymentReconciliationReport,
  products,
}: {
  cashClosurePreview: CashClosure;
  claims: OrderClaim[];
  orderQualityReport: AdvancedOrderQualityReport;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  products: Product[];
}): LossShrinkageReport => {
  const lines: LossShrinkageLine[] = [];

  products
    .filter((product) => product.active && product.stock > 0 && (product.soldCount ?? 0) <= 0)
    .slice(0, 8)
    .forEach((product) => {
      addLine(lines, {
        action: 'Revisar vencimiento, rotacion o liquidacion controlada.',
        amount: product.stock * (product.cost ?? product.price * 0.6) * 0.25,
        evidence: `${product.stock} ${product.unit} sin rotacion registrada.`,
        id: `expiration-${product.id}`,
        lossType: 'expiration',
        responsible: 'Inventario',
        rootCause: 'Producto sin rotacion o riesgo de vencimiento.',
        title: product.name,
      });
    });

  products
    .filter((product) => product.active && product.stock <= 0)
    .forEach((product) => {
      addLine(lines, {
        action: 'Reponer o transferir stock antes de activar campanas.',
        amount: Math.max(product.minStock ?? 1, 1) * product.price * 0.2,
        evidence: `Stock ${product.stock}, minimo ${product.minStock ?? 0}.`,
        id: `stockout-${product.id}`,
        lossType: 'stockout',
        responsible: 'Inventario',
        rootCause: 'Quiebre de stock con venta potencial perdida.',
        title: product.name,
      });
    });

  claims
    .filter((claim) => claim.reason === 'damaged_product')
    .forEach((claim) => {
      addLine(lines, {
        action: 'Registrar merma, evidenciar foto y revisar embalaje.',
        amount: claim.compensation?.amount ?? claim.total * 0.12,
        evidence: claim.photoUri ? 'Foto registrada' : 'Sin foto de merma',
        id: `breakage-${claim.id}`,
        lossType: 'breakage',
        responsible: claim.assignedTo ?? 'Operaciones',
        rootCause: 'Rotura o dano reportado por cliente.',
        title: `${claim.orderId} - ${claim.customerName}`,
      });
    });

  orderQualityReport.issues
    .filter((issue) => issue.issueType === 'missing_product' || issue.issueType === 'substitution' || issue.issueType === 'claim')
    .forEach((issue) => {
      addLine(lines, {
        action: issue.preventiveAction,
        amount: issue.costImpact,
        evidence: issue.detail,
        id: `quality-${issue.id}`,
        lossType: 'preparation_error',
        responsible: issue.responsible,
        rootCause: 'Error de preparacion, sustitucion o reclamo operativo.',
        title: `${issue.orderId} - ${issue.customerName}`,
      });
    });

  orders
    .filter((order) => order.status !== 'cancelled')
    .forEach((order) => {
      const subtotal = getOrderSubtotal(order);
      const discount = Math.max(0, order.discount ?? subtotal + (order.deliveryFee ?? 0) - order.total);
      const allowedDiscount = subtotal * 0.15;

      if (discount > allowedDiscount) {
        addLine(lines, {
          action: 'Revisar politica de descuento y aprobacion por margen.',
          amount: discount - allowedDiscount,
          evidence: `Descuento ${discount.toFixed(2)} sobre subtotal ${subtotal.toFixed(2)}.`,
          id: `discount-${order.id}`,
          lossType: 'excessive_discount',
          responsible: 'Ventas',
          rootCause: 'Descuento excesivo frente al margen permitido.',
          title: `${order.id} - ${order.customerName}`,
        });
      }

      if (order.paymentStatus === 'refunded') {
        addLine(lines, {
          action: 'Conciliar devolucion y causa raiz del reembolso.',
          amount: order.total,
          evidence: `Pago ${order.paymentStatus}.`,
          id: `refund-${order.id}`,
          lossType: 'refund_return',
          responsible: 'Caja',
          rootCause: 'Reembolso o devolucion registrada.',
          title: `${order.id} - ${order.customerName}`,
        });
      }
    });

  if (Math.abs(cashClosurePreview.difference) > 0) {
    const lossType: LossShrinkageType = cashClosurePreview.difference < 0 ? 'internal_theft_risk' : 'cash_difference';

    addLine(lines, {
      action: 'Recontar, documentar motivo y aprobar diferencia.',
      amount: Math.abs(cashClosurePreview.difference),
      evidence: `Caja ${cashClosurePreview.businessDate}: diferencia ${cashClosurePreview.difference.toFixed(2)}.`,
      id: `cash-${cashClosurePreview.businessDate}`,
      lossType,
      responsible: 'Caja',
      rootCause: cashClosurePreview.difference < 0 ? 'Faltante de caja o riesgo interno.' : 'Diferencia de caja.',
      title: `Caja ${cashClosurePreview.businessDate}`,
    });
  }

  paymentReconciliationReport.issues
    .filter((issue) => issue.type === 'duplicate_operation_number' || issue.type === 'duplicate_payment_proof')
    .forEach((issue) => {
      addLine(lines, {
        action: 'Bloquear duplicado hasta validar operacion real.',
        amount: 0.01,
        evidence: issue.detail,
        id: `payment-risk-${issue.id}`,
        lossType: 'cash_difference',
        responsible: 'Caja',
        rootCause: 'Riesgo de duplicado en pago digital.',
        title: `${issue.orderId} - ${issue.title}`,
      });
    });

  const sortedLines = lines.sort((first, second) => second.amount - first.amount || first.title.localeCompare(second.title));
  const sumByType = (types: LossShrinkageType[]) =>
    roundMoney(sortedLines.filter((line) => types.includes(line.lossType)).reduce((total, line) => total + line.amount, 0));
  const rootCauseCounts = sortedLines.reduce<Map<string, number>>((counts, line) => {
    counts.set(line.rootCause, (counts.get(line.rootCause) ?? 0) + 1);
    return counts;
  }, new Map());
  const topRootCause = [...rootCauseCounts.entries()].sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0]))[0]?.[0];

  return {
    generatedAt: new Date().toISOString(),
    lines: sortedLines,
    summary: {
      cashLossAmount: sumByType(['cash_difference', 'internal_theft_risk', 'refund_return']),
      discountLossAmount: sumByType(['excessive_discount']),
      lossTypeCount: new Set(sortedLines.map((line) => line.lossType)).size,
      operationalLossAmount: sumByType(['breakage', 'preparation_error']),
      stockLossAmount: sumByType(['expiration', 'stockout']),
      totalLossAmount: roundMoney(sortedLines.reduce((total, line) => total + line.amount, 0)),
      topRootCause,
    },
  };
};
