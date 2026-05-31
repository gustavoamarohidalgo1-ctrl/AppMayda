import type { AdminOrder } from '../services/adminOrderService';
import { createBusinessDateKey } from './cashClose';
import { formatCurrency } from './currency';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';

export type SunatDocumentType = 'boleta' | 'factura' | 'nota_credito';
export type SunatDocumentStatus = 'draft' | 'issued' | 'ready' | 'rejected' | 'voided';
export type CustomerTaxDocumentType = 'dni' | 'ruc' | 'sin_documento';

export type SunatTaxableOrder = AdminOrder & {
  sunatAccountingExportedAt?: string;
  sunatCorrelative?: number;
  customerDocumentNumber?: string;
  customerDocumentType?: CustomerTaxDocumentType;
  storeId?: string;
  sunatDocumentId?: string;
  sunatDocumentStatus?: SunatDocumentStatus;
  sunatDocumentType?: SunatDocumentType;
  sunatError?: string;
  sunatIssuedAt?: string;
  sunatProvider?: string;
  sunatSeries?: string;
};

export type SunatComplianceLine = {
  blockedReasons: string[];
  correlative: number;
  customerDocumentNumber?: string;
  customerDocumentType: CustomerTaxDocumentType;
  documentId?: string;
  documentNumber: string;
  documentType: SunatDocumentType;
  error?: string;
  exportReady: boolean;
  grossAmount: number;
  igvAmount: number;
  issuedAt?: string;
  orderId: string;
  provider?: string;
  series: string;
  status: SunatDocumentStatus;
  storeId: string;
  taxableAmount: number;
};

export type SunatStoreSummary = {
  documentCount: number;
  grossAmount: number;
  igvAmount: number;
  readyCount: number;
  storeId: string;
};

export type SunatComplianceReport = {
  creditNoteCandidates: SunatComplianceLine[];
  generatedAt: string;
  lines: SunatComplianceLine[];
  monthKey: string;
  providerReadiness: {
    blockedCount: number;
    readyToSendCount: number;
    requiredFields: string[];
  };
  storeSummaries: SunatStoreSummary[];
  summary: {
    boletaCount: number;
    draftCount: number;
    exportReadyCount: number;
    facturaCount: number;
    grossAmount: number;
    igvAmount: number;
    issuedCount: number;
    missingCustomerDocumentCount: number;
    notaCreditoCount: number;
    readyCount: number;
    rejectedCount: number;
    taxableAmount: number;
    voidedCount: number;
  };
};

const IGV_RATE = 0.18;
const DEFAULT_SUNAT_SERIES: Record<SunatDocumentType, string> = {
  boleta: 'B001',
  factura: 'F001',
  nota_credito: 'FC01',
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const normalizeTaxDocumentNumber = (value?: string) => value?.replace(/\D/g, '') ?? '';

export const inferCustomerTaxDocumentType = (
  documentNumber?: string,
): CustomerTaxDocumentType => {
  const normalizedDocument = normalizeTaxDocumentNumber(documentNumber);

  if (normalizedDocument.length === 11) {
    return 'ruc';
  }

  if (normalizedDocument.length === 8) {
    return 'dni';
  }

  return 'sin_documento';
};

export const getSunatDocumentTypeForOrder = (order: SunatTaxableOrder): SunatDocumentType => {
  if (order.sunatDocumentType) {
    return order.sunatDocumentType;
  }

  const documentType = order.customerDocumentType ?? inferCustomerTaxDocumentType(order.customerDocumentNumber);

  return documentType === 'ruc' ? 'factura' : 'boleta';
};

const isValidCustomerDocument = (
  documentType: CustomerTaxDocumentType,
  documentNumber?: string,
) => {
  const normalizedDocument = normalizeTaxDocumentNumber(documentNumber);

  if (documentType === 'dni') {
    return normalizedDocument.length === 8;
  }

  if (documentType === 'ruc') {
    return normalizedDocument.length === 11;
  }

  return false;
};

const isInMonth = (value: string, monthKey: string) => {
  const timestamp = Date.parse(value);

  if (Number.isNaN(timestamp)) {
    return false;
  }

  const date = new Date(timestamp);
  const orderMonthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

  return orderMonthKey === monthKey;
};

const getMonthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

const formatCorrelative = (value: number) => String(Math.max(1, Math.trunc(value))).padStart(8, '0');

const getSunatStatus = (
  order: SunatTaxableOrder,
  blockedReasons: string[],
): SunatDocumentStatus => {
  if (order.sunatDocumentStatus) {
    return order.sunatDocumentStatus;
  }

  if (order.status === 'cancelled') {
    return 'voided';
  }

  return blockedReasons.length > 0 ? 'draft' : 'ready';
};

const getSunatSeries = (order: SunatTaxableOrder, documentType: SunatDocumentType) =>
  order.sunatSeries?.trim() || DEFAULT_SUNAT_SERIES[documentType];

export const buildSunatComplianceReport = ({
  monthDate = new Date(),
  now = new Date(),
  orders,
}: {
  monthDate?: Date;
  now?: Date;
  orders: SunatTaxableOrder[];
}): SunatComplianceReport => {
  const monthKey = getMonthKey(monthDate);
  const correlativeCounters: Record<SunatDocumentType, number> = {
    boleta: 1,
    factura: 1,
    nota_credito: 1,
  };
  const lines = orders
    .filter((order) => isInMonth(order.createdAt, monthKey))
    .map<SunatComplianceLine>((order) => {
      const storeId = normalizeStoreId(order.storeId);
      const customerDocumentNumber = normalizeTaxDocumentNumber(order.customerDocumentNumber);
      const customerDocumentType = order.customerDocumentType ?? inferCustomerTaxDocumentType(customerDocumentNumber);
      const documentType = getSunatDocumentTypeForOrder(order);
      const grossAmount = roundMoney(Math.max(0, order.total));
      const taxableAmount = roundMoney(grossAmount / (1 + IGV_RATE));
      const igvAmount = roundMoney(grossAmount - taxableAmount);
      const blockedReasons: string[] = [];
      const series = getSunatSeries(order, documentType);
      const correlative = order.sunatCorrelative ?? correlativeCounters[documentType];
      const documentNumber = order.sunatDocumentId ?? `${series}-${formatCorrelative(correlative)}`;

      correlativeCounters[documentType] = Math.max(correlativeCounters[documentType], correlative + 1);

      if (order.status !== 'cancelled' && !isValidCustomerDocument(customerDocumentType, customerDocumentNumber)) {
        blockedReasons.push('Falta DNI/RUC valido del cliente.');
      }

      if (documentType === 'factura' && customerDocumentType !== 'ruc') {
        blockedReasons.push('Factura requiere RUC.');
      }

      if (grossAmount <= 0) {
        blockedReasons.push('El comprobante requiere un total mayor a cero.');
      }

      if (order.sunatDocumentStatus === 'rejected' && order.sunatError) {
        blockedReasons.push(order.sunatError);
      }

      const status = getSunatStatus(order, blockedReasons);

      return {
        blockedReasons,
        correlative,
        customerDocumentNumber: customerDocumentNumber || undefined,
        customerDocumentType,
        documentId: order.sunatDocumentId,
        documentNumber,
        documentType,
        error: order.sunatError,
        exportReady: status === 'issued' || status === 'ready',
        grossAmount,
        igvAmount,
        issuedAt: order.sunatIssuedAt,
        orderId: order.id,
        provider: order.sunatProvider,
        series,
        status,
        storeId,
        taxableAmount,
      };
    });
  const creditNoteCandidates = lines.filter((line) => line.status === 'voided' || line.documentType === 'nota_credito');
  const storeSummaries = [...lines.reduce<Map<string, SunatStoreSummary>>((summary, line) => {
    const current = summary.get(line.storeId) ?? {
      documentCount: 0,
      grossAmount: 0,
      igvAmount: 0,
      readyCount: 0,
      storeId: line.storeId || DEFAULT_STORE_ID,
    };

    current.documentCount += 1;
    current.grossAmount += line.grossAmount;
    current.igvAmount += line.igvAmount;

    if (line.status === 'ready') {
      current.readyCount += 1;
    }

    summary.set(line.storeId, current);
    return summary;
  }, new Map<string, SunatStoreSummary>()).values()].map((summary) => ({
    ...summary,
    grossAmount: roundMoney(summary.grossAmount),
    igvAmount: roundMoney(summary.igvAmount),
  }));
  const grossAmount = roundMoney(lines.reduce((total, line) => total + line.grossAmount, 0));
  const taxableAmount = roundMoney(lines.reduce((total, line) => total + line.taxableAmount, 0));
  const igvAmount = roundMoney(lines.reduce((total, line) => total + line.igvAmount, 0));

  return {
    creditNoteCandidates,
    generatedAt: now.toISOString(),
    lines,
    monthKey,
    providerReadiness: {
      blockedCount: lines.filter((line) => line.status === 'draft' || line.status === 'rejected').length,
      readyToSendCount: lines.filter((line) => line.status === 'ready').length,
      requiredFields: [
        'tipo_comprobante',
        'serie',
        'correlativo',
        'dni_o_ruc_cliente',
        'detalle_items',
        'subtotal',
        'igv',
        'total',
      ],
    },
    storeSummaries,
    summary: {
      boletaCount: lines.filter((line) => line.documentType === 'boleta').length,
      draftCount: lines.filter((line) => line.status === 'draft').length,
      exportReadyCount: lines.filter((line) => line.exportReady).length,
      facturaCount: lines.filter((line) => line.documentType === 'factura').length,
      grossAmount,
      igvAmount,
      issuedCount: lines.filter((line) => line.status === 'issued').length,
      missingCustomerDocumentCount: lines.filter((line) => line.customerDocumentType === 'sin_documento').length,
      notaCreditoCount: creditNoteCandidates.length,
      readyCount: lines.filter((line) => line.status === 'ready').length,
      rejectedCount: lines.filter((line) => line.status === 'rejected').length,
      taxableAmount,
      voidedCount: lines.filter((line) => line.status === 'voided').length,
    },
  };
};

export const createSunatComplianceCsv = (report: SunatComplianceReport) => {
  const rows = [
    ['Mes', report.monthKey],
    ['Generado', report.generatedAt],
    ['Total bruto', report.summary.grossAmount.toFixed(2)],
    ['Base imponible', report.summary.taxableAmount.toFixed(2)],
    ['IGV', report.summary.igvAmount.toFixed(2)],
    ['Listos proveedor', String(report.providerReadiness.readyToSendCount)],
    ['Bloqueados', String(report.providerReadiness.blockedCount)],
    [],
    [
      'orderId',
      'storeId',
      'tipo',
      'serie',
      'correlativo',
      'comprobante',
      'estado',
      'documento_cliente',
      'numero_cliente',
      'bruto',
      'base',
      'igv',
      'proveedor',
      'error',
      'exportable_contable',
      'motivos',
    ],
    ...report.lines.map((line) => [
      line.orderId,
      line.storeId,
      line.documentType,
      line.series,
      formatCorrelative(line.correlative),
      line.documentNumber,
      line.status,
      line.customerDocumentType,
      line.customerDocumentNumber ?? '',
      line.grossAmount.toFixed(2),
      line.taxableAmount.toFixed(2),
      line.igvAmount.toFixed(2),
      line.provider ?? '',
      line.error ?? '',
      line.exportReady ? 'si' : 'no',
      line.blockedReasons.join(' | '),
    ]),
  ];

  return rows.map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(',')).join('\n');
};

export const createSunatProviderPayloadPreview = (line: SunatComplianceLine) => ({
  correlative: line.correlative,
  customer_document_number: line.customerDocumentNumber ?? null,
  customer_document_type: line.customerDocumentType,
  document_number: line.documentNumber,
  document_type: line.documentType,
  gross_amount: line.grossAmount,
  igv_amount: line.igvAmount,
  issue_date: createBusinessDateKey(new Date(line.issuedAt ?? Date.now())),
  order_id: line.orderId,
  series: line.series,
  status: line.status,
  taxable_amount: line.taxableAmount,
});

export const createSunatAccountingExportCsv = (report: SunatComplianceReport) => {
  const rows = [
    [
      'periodo',
      'fecha_emision',
      'tipo_comprobante',
      'serie',
      'correlativo',
      'comprobante',
      'cliente_tipo_doc',
      'cliente_numero_doc',
      'base_imponible',
      'igv',
      'total',
      'estado_sunat',
      'pedido',
    ],
    ...report.lines
      .filter((line) => line.exportReady)
      .map((line) => [
        report.monthKey,
        createBusinessDateKey(new Date(line.issuedAt ?? report.generatedAt)),
        line.documentType,
        line.series,
        formatCorrelative(line.correlative),
        line.documentNumber,
        line.customerDocumentType,
        line.customerDocumentNumber ?? '',
        line.taxableAmount.toFixed(2),
        line.igvAmount.toFixed(2),
        line.grossAmount.toFixed(2),
        line.status,
        line.orderId,
      ]),
  ];

  return rows.map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(',')).join('\n');
};

export const describeSunatLine = (line: SunatComplianceLine) =>
  `${line.documentType.toUpperCase()} ${line.documentNumber}: ${formatCurrency(line.grossAmount)} · ${line.status}`;
