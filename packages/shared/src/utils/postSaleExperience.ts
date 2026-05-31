import type { AdminOrder } from '../services/adminOrderService';
import type { CustomerCrmInsight } from './customerCrm';
import type { OrderClaim } from './orderClaims';
import type { OrderPreparationRecord } from './orderPreparationQuality';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { ReturnsRefundsReport } from './returnsRefunds';

export type PostSaleExperienceStatus = 'at_risk' | 'healthy' | 'lost' | 'recovered';

export type PostSaleExperienceCustomerLine = {
  claimCount: number;
  customerName: string;
  customerPhone: string;
  delayedOrderCount: number;
  lastIssueAt?: string;
  orderCount: number;
  paymentIssueCount: number;
  recommendation: string;
  repurchaseAfterClaim: boolean;
  responseHours: number | null;
  returnRefundCount: number;
  satisfactionScore: number;
  status: PostSaleExperienceStatus;
  substitutionCount: number;
};

export type PostSaleExperienceReport = {
  customers: PostSaleExperienceCustomerLine[];
  generatedAt: string;
  summary: {
    atRiskCount: number;
    averageResponseHours: number;
    claimCount: number;
    customerCount: number;
    delayedOrderCount: number;
    lostCount: number;
    paymentIssueCount: number;
    recoveredCount: number;
    repurchaseAfterClaimCount: number;
    returnRefundCount: number;
    substitutionCount: number;
  };
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const roundHours = (value: number) => Math.round(value * 10) / 10;

const normalizePhone = (value: string) => value.replace(/\D/g, '') || value;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const isDelayedOrder = (order: AdminOrder, now: Date) => {
  if (order.status === 'delivered' || order.status === 'cancelled') {
    return false;
  }

  const eta = parseTime(order.estimatedDeliveryAt);

  if (eta > 0) {
    return eta < now.getTime();
  }

  return now.getTime() - parseTime(order.createdAt) > 90 * 60 * 1000;
};

const getPreparationIssueCount = (record: OrderPreparationRecord) =>
  (record.checklist.productLines ?? []).reduce((total, line) => (
    total + (line.substitutedWith ? 1 : 0) + (line.missingQuantity > 0 ? 1 : 0)
  ), 0);

const getClaimResponseHours = (claim: OrderClaim, now: Date) => {
  const start = parseTime(claim.createdAt);
  const responseAt = claim.resolvedAt ??
    [...(claim.contactHistory ?? [])].sort((first, second) => parseTime(first.contactedAt) - parseTime(second.contactedAt))[0]?.contactedAt ??
    (claim.status === 'open' || claim.status === 'in_review' ? now.toISOString() : claim.updatedAt);
  const end = parseTime(responseAt);

  if (start <= 0 || end <= 0) {
    return null;
  }

  return Math.max(0, (end - start) / HOUR_MS);
};

const getLastIssueAt = (values: Array<string | undefined>) => {
  const sorted = values
    .map(parseTime)
    .filter((time) => time > 0)
    .sort((first, second) => second - first);

  return sorted[0] ? new Date(sorted[0]).toISOString() : undefined;
};

const getRecommendation = ({
  status,
  paymentIssueCount,
  returnRefundCount,
}: Pick<PostSaleExperienceCustomerLine, 'paymentIssueCount' | 'returnRefundCount' | 'status'>) => {
  if (status === 'recovered') {
    return 'Cliente recuperado: cerrar aprendizaje y sostener recompra sin descuento excesivo.';
  }

  if (status === 'lost') {
    return 'Cliente perdido probable: revisar causa, llamar y decidir recuperacion con margen protegido.';
  }

  if (paymentIssueCount > 0) {
    return 'Resolver comprobante observado antes de pedir recompra.';
  }

  if (returnRefundCount > 0) {
    return 'Cerrar devolucion/reembolso con evidencia y medir siguiente compra.';
  }

  if (status === 'at_risk') {
    return 'Contactar, explicar solucion y dejar responsable hasta cierre.';
  }

  return 'Experiencia sana: mantener seguimiento normal.';
};

const compareCustomers = (first: PostSaleExperienceCustomerLine, second: PostSaleExperienceCustomerLine) => {
  const rank: Record<PostSaleExperienceStatus, number> = { at_risk: 0, lost: 1, recovered: 2, healthy: 3 };

  return rank[first.status] - rank[second.status] ||
    first.satisfactionScore - second.satisfactionScore ||
    second.claimCount - first.claimCount ||
    first.customerName.localeCompare(second.customerName);
};

export const buildPostSaleExperienceReport = ({
  claims,
  customerInsights,
  now = new Date(),
  orders,
  paymentReconciliationReport,
  preparations,
  returnsRefundsReport,
}: {
  claims: OrderClaim[];
  customerInsights: CustomerCrmInsight<AdminOrder>[];
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  preparations: OrderPreparationRecord[];
  returnsRefundsReport: ReturnsRefundsReport;
}): PostSaleExperienceReport => {
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const ordersByPhone = orders.reduce<Map<string, AdminOrder[]>>((groups, order) => {
    const phone = normalizePhone(order.customerPhone);
    groups.set(phone, [...(groups.get(phone) ?? []), order]);
    return groups;
  }, new Map<string, AdminOrder[]>());
  const claimsByPhone = claims.reduce<Map<string, OrderClaim[]>>((groups, claim) => {
    const phone = normalizePhone(claim.customerPhone);
    groups.set(phone, [...(groups.get(phone) ?? []), claim]);
    return groups;
  }, new Map<string, OrderClaim[]>());
  const preparationsByOrderId = new Map(preparations.map((record) => [record.orderId, record]));
  const paymentIssuesByPhone = paymentReconciliationReport.issues.reduce<Map<string, number>>((groups, issue) => {
    const order = ordersById.get(issue.orderId);

    if (!order) {
      return groups;
    }

    const phone = normalizePhone(order.customerPhone);
    groups.set(phone, (groups.get(phone) ?? 0) + 1);
    return groups;
  }, new Map<string, number>());
  const refundsByPhone = returnsRefundsReport.lines.reduce<Map<string, number>>((groups, line) => {
    const phone = normalizePhone(line.customerPhone);
    groups.set(phone, (groups.get(phone) ?? 0) + 1);
    return groups;
  }, new Map<string, number>());
  const customerPhones = new Set([
    ...customerInsights.map((customer) => normalizePhone(customer.phone)),
    ...ordersByPhone.keys(),
    ...claimsByPhone.keys(),
    ...refundsByPhone.keys(),
  ]);
  const customers = [...customerPhones].map<PostSaleExperienceCustomerLine>((phone) => {
    const insight = customerInsights.find((customer) => normalizePhone(customer.phone) === phone);
    const customerOrders = (ordersByPhone.get(phone) ?? insight?.orders ?? [])
      .filter((order) => order.status !== 'cancelled')
      .sort((first, second) => parseTime(first.createdAt) - parseTime(second.createdAt));
    const customerClaims = claimsByPhone.get(phone) ?? [];
    const delayedOrderCount = customerOrders.filter((order) => isDelayedOrder(order, now)).length;
    const substitutionCount = customerOrders.reduce((total, order) => total + getPreparationIssueCount(preparationsByOrderId.get(order.id) ?? {
      checklist: { paymentConfirmed: false, productLines: [], productsConfirmed: false, quantitiesConfirmed: false },
      createdAt: order.createdAt,
      id: `empty-${order.id}`,
      orderId: order.id,
      preparedBy: '',
      updatedAt: order.createdAt,
    }), 0);
    const paymentIssueCount = (paymentIssuesByPhone.get(phone) ?? 0) + customerClaims.filter((claim) => claim.reason === 'payment_issue').length;
    const returnRefundCount = refundsByPhone.get(phone) ?? 0;
    const latestClaimAt = Math.max(0, ...customerClaims.map((claim) => parseTime(claim.createdAt)));
    const repurchaseAfterClaim = latestClaimAt > 0 && customerOrders.some((order) => parseTime(order.createdAt) > latestClaimAt);
    const responseSamples = customerClaims
      .map((claim) => getClaimResponseHours(claim, now))
      .filter((value): value is number => value !== null);
    const responseHours = responseSamples.length > 0
      ? roundHours(responseSamples.reduce((total, value) => total + value, 0) / responseSamples.length)
      : null;
    const issueCount = customerClaims.length + delayedOrderCount + substitutionCount + paymentIssueCount + returnRefundCount;
    const lastIssueAt = getLastIssueAt([
      ...customerClaims.map((claim) => claim.updatedAt ?? claim.createdAt),
      ...customerOrders.filter((order) => isDelayedOrder(order, now)).map((order) => order.estimatedDeliveryAt ?? order.createdAt),
    ]);
    const openClaimCount = customerClaims.filter((claim) => claim.status === 'open' || claim.status === 'in_review').length;
    const lastIssueTime = parseTime(lastIssueAt);
    const status: PostSaleExperienceStatus =
      issueCount === 0
        ? 'healthy'
        : repurchaseAfterClaim && openClaimCount === 0
          ? 'recovered'
          : lastIssueTime > 0 && now.getTime() - lastIssueTime > 21 * DAY_MS && !repurchaseAfterClaim
            ? 'lost'
            : 'at_risk';
    const satisfactionScore = Math.max(
      0,
      100 -
        customerClaims.length * 14 -
        delayedOrderCount * 10 -
        substitutionCount * 8 -
        paymentIssueCount * 8 -
        returnRefundCount * 12 +
        (repurchaseAfterClaim ? 12 : 0),
    );
    const line = {
      claimCount: customerClaims.length,
      customerName: insight?.name ?? customerOrders[0]?.customerName ?? customerClaims[0]?.customerName ?? phone,
      customerPhone: phone,
      delayedOrderCount,
      lastIssueAt,
      orderCount: customerOrders.length,
      paymentIssueCount,
      recommendation: '',
      repurchaseAfterClaim,
      responseHours,
      returnRefundCount,
      satisfactionScore,
      status,
      substitutionCount,
    };

    return {
      ...line,
      recommendation: getRecommendation(line),
    };
  }).sort(compareCustomers);
  const responseSamples = customers
    .map((customer) => customer.responseHours)
    .filter((value): value is number => value !== null);

  return {
    customers,
    generatedAt: now.toISOString(),
    summary: {
      atRiskCount: customers.filter((customer) => customer.status === 'at_risk').length,
      averageResponseHours: responseSamples.length > 0
        ? roundHours(responseSamples.reduce((total, value) => total + value, 0) / responseSamples.length)
        : 0,
      claimCount: customers.reduce((total, customer) => total + customer.claimCount, 0),
      customerCount: customers.length,
      delayedOrderCount: customers.reduce((total, customer) => total + customer.delayedOrderCount, 0),
      lostCount: customers.filter((customer) => customer.status === 'lost').length,
      paymentIssueCount: customers.reduce((total, customer) => total + customer.paymentIssueCount, 0),
      recoveredCount: customers.filter((customer) => customer.status === 'recovered').length,
      repurchaseAfterClaimCount: customers.filter((customer) => customer.repurchaseAfterClaim).length,
      returnRefundCount: customers.reduce((total, customer) => total + customer.returnRefundCount, 0),
      substitutionCount: customers.reduce((total, customer) => total + customer.substitutionCount, 0),
    },
  };
};
