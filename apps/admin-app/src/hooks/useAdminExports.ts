import { Alert } from 'react-native';

import type { AuditEntityType, AuditEvent } from '@appmayda/shared/admin';
import type { CashClosure } from '@appmayda/shared/admin';
import type { AccountingMonthlyReport, DigitalPaymentLedgerReport, ExecutiveBiReport, OperatingExpense, SunatComplianceReport } from '@appmayda/shared/admin';
import { exportTextFile } from '@appmayda/shared/admin';
import type { PaymentMethod } from '@appmayda/shared/admin';
import { formatCurrency } from '@appmayda/shared/admin';
import type { AdminReportSnapshot } from '@appmayda/shared/admin';
import { createExecutiveBiCsv, createSunatAccountingExportCsv, createSunatComplianceCsv } from '@appmayda/shared/admin';
import {
  createSyncDiagnosticsCsv,
  type SyncDiagnostics,
} from '@appmayda/shared/sync';

type AuditRecorder = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

type UseAdminExportsParams = {
  accountingMonthlyReport: AccountingMonthlyReport;
  cashClosures: CashClosure[];
  digitalPaymentLedgerReport: DigitalPaymentLedgerReport;
  executiveBiReport: ExecutiveBiReport;
  generateReportSnapshot: () => AdminReportSnapshot;
  onRecordAudit: AuditRecorder;
  operatingExpenses: OperatingExpense[];
  reportEndDate: string;
  reportMarginValue: number;
  reportSnapshot: AdminReportSnapshot | null;
  reportStartDate: string;
  selectedStoreLabel: string;
  sunatComplianceReport: SunatComplianceReport;
  syncDiagnostics: SyncDiagnostics;
};

const escapeCsvValue = (value: string) => `"${value.replace(/"/g, '""')}"`;
const createExportTimestamp = () => new Date().toISOString().replace(/[:.]/g, '-');

export function useAdminExports({
  accountingMonthlyReport,
  cashClosures,
  digitalPaymentLedgerReport,
  executiveBiReport,
  generateReportSnapshot,
  onRecordAudit,
  operatingExpenses,
  reportEndDate,
  reportMarginValue,
  reportSnapshot,
  reportStartDate,
  selectedStoreLabel,
  sunatComplianceReport,
  syncDiagnostics,
}: UseAdminExportsParams) {
  const exportReport = async () => {
    const snapshot = reportSnapshot ?? generateReportSnapshot();
    const csvRows = [
      ['Rango inicio', reportStartDate || 'sin inicio'],
      ['Rango fin', reportEndDate || 'sin fin'],
      ['Margen respaldo', `${Math.round(reportMarginValue * 100)}%`],
      ['Ventas', snapshot.totalSales.toFixed(2)],
      ['Costo mercaderia', snapshot.merchandiseCost.toFixed(2)],
      ['Utilidad bruta', snapshot.grossProfit.toFixed(2)],
      ['Gastos operativos', snapshot.operatingExpenses.toFixed(2)],
      ['Utilidad neta', snapshot.netProfit.toFixed(2)],
      ['Margen real', `${Math.round(snapshot.marginRate * 100)}%`],
      ['Efectivo esperado', snapshot.cashVsPurchases.expectedCash.toFixed(2)],
      ['Compras pagadas', snapshot.cashVsPurchases.paidPurchases.toFixed(2)],
      [],
      ['Producto', 'Unidades', 'Ventas', 'Costo mercaderia', 'Utilidad', 'Margen', 'Alerta margen'],
      ...snapshot.products.map((product) => [
        product.name,
        String(product.quantity),
        product.revenue.toFixed(2),
        product.cost.toFixed(2),
        product.profit.toFixed(2),
        `${Math.round(product.marginRate * 100)}%`,
        product.lowMarginAlert ? 'si' : 'no',
      ]),
      [],
      ['Pedido', 'Cliente', 'Fecha', 'Ventas', 'Costo mercaderia', 'Utilidad', 'Margen'],
      ...snapshot.orderProfits.map((order) => [
        order.id,
        order.customerName,
        order.createdAt,
        order.sales.toFixed(2),
        order.cost.toFixed(2),
        order.profit.toFixed(2),
        `${Math.round(order.marginRate * 100)}%`,
      ]),
    ];
    const csv = csvRows.map((row) => row.map(escapeCsvValue).join(',')).join('\n');

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir reporte de ventas',
        fileName: `appmayda-reporte-ventas-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
      await onRecordAudit('report_exported', 'report', 'sales', `${snapshot.products.length} productos`);
    } catch {
      await onRecordAudit('report_exported', 'report', 'sales', `${snapshot.products.length} productos`);
      Alert.alert('Reporte generado', `Ventas totales: ${formatCurrency(snapshot.totalSales)}`);
    }
  };

  const exportSyncDiagnostics = async () => {
    const csv = createSyncDiagnosticsCsv(syncDiagnostics);

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir diagnostico de sincronizacion',
        fileName: `appmayda-diagnostico-sync-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
      await onRecordAudit(
        'sync_diagnostics_exported',
        'report',
        'sync',
        `${syncDiagnostics.pendingOutboxCount} outbox pendientes`,
      );
    } catch {
      await onRecordAudit(
        'sync_diagnostics_exported',
        'report',
        'sync',
        `${syncDiagnostics.pendingOutboxCount} outbox pendientes`,
      );
      Alert.alert('Diagnostico listo', `${syncDiagnostics.pendingOutboxCount} acciones pendientes incluidas.`);
    }
  };

  const exportCashClosuresCsv = async () => {
    const csvRows = [
      [
        'businessDate',
        'closedAt',
        'expectedTotal',
        'countedTotal',
        'difference',
        'expenseTotal',
        'Efectivo contado',
        'Yape contado',
        'Plin contado',
        'snapshotPedidos',
        'snapshotCancelados',
        'snapshotVentas',
        'snapshotEfectivoPendiente',
        'notes',
      ],
      ...cashClosures.map((closure) => {
        const paymentByMethod = closure.payments.reduce<Record<PaymentMethod, number>>(
          (summary, payment) => ({
            ...summary,
            [payment.method]: payment.countedTotal,
          }),
          { Efectivo: 0, Plin: 0, Yape: 0 },
        );

        return [
          closure.businessDate,
          closure.closedAt,
          closure.expectedTotal.toFixed(2),
          closure.countedTotal.toFixed(2),
          closure.difference.toFixed(2),
          (closure.expenseTotal ?? closure.snapshot?.summary.expenseTotal ?? 0).toFixed(2),
          paymentByMethod.Efectivo.toFixed(2),
          paymentByMethod.Yape.toFixed(2),
          paymentByMethod.Plin.toFixed(2),
          String(closure.snapshot?.summary.totalOrders ?? 0),
          String(closure.snapshot?.summary.cancelledOrders ?? 0),
          (closure.snapshot?.summary.totalSales ?? 0).toFixed(2),
          (closure.snapshot?.summary.pendingCashTotal ?? 0).toFixed(2),
          closure.notes,
        ];
      }),
    ];
    const csv = csvRows.map((row) => row.map(escapeCsvValue).join(',')).join('\n');

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir cierres de caja',
        fileName: `appmayda-cierres-caja-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
      await onRecordAudit('cash_closures_exported', 'report', 'cash', `${cashClosures.length} cierres`);
    } catch {
      await onRecordAudit('cash_closures_exported', 'report', 'cash', `${cashClosures.length} cierres`);
      Alert.alert('Cierres listos', `${cashClosures.length} cierres preparados para exportar.`);
    }
  };

  const exportAccountingCsv = async () => {
    const monthExpenses = operatingExpenses.filter((expense) => expense.businessDate.startsWith(accountingMonthlyReport.monthKey));
    const csvRows = [
      ['Mes', accountingMonthlyReport.monthKey],
      ['Ventas', accountingMonthlyReport.sales.toFixed(2)],
      ['Costo mercaderia vendida', accountingMonthlyReport.merchandiseCost.toFixed(2)],
      ['Utilidad bruta', accountingMonthlyReport.grossProfit.toFixed(2)],
      ['Gastos operativos', accountingMonthlyReport.operatingExpenses.toFixed(2)],
      ['Utilidad neta', accountingMonthlyReport.netProfit.toFixed(2)],
      ['Compras pagadas', accountingMonthlyReport.paidPurchases.toFixed(2)],
      ['Flujo despues de compras', accountingMonthlyReport.cashFlowAfterPurchases.toFixed(2)],
      [],
      ['Gastos por categoria', 'Total'],
      ...accountingMonthlyReport.expenseByCategory.map((line) => [line.label, line.total.toFixed(2)]),
      [],
      ['Gastos por metodo', 'Total'],
      ...accountingMonthlyReport.expenseByPaymentMethod.map((line) => [line.label, line.total.toFixed(2)]),
      [],
      ['Fecha', 'Categoria', 'Metodo', 'Monto', 'Nota', 'Registrado por'],
      ...monthExpenses.map((expense) => [
        expense.createdAt,
        expense.category,
        expense.paymentMethod,
        expense.amount.toFixed(2),
        expense.note ?? '',
        expense.paidBy ?? '',
      ]),
    ];
    const csv = csvRows.map((row) => row.map(escapeCsvValue).join(',')).join('\n');

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir reporte contable',
        fileName: `appmayda-contabilidad-${accountingMonthlyReport.monthKey}-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
      await onRecordAudit('accounting_report_exported', 'report', accountingMonthlyReport.monthKey, `${monthExpenses.length} gastos`);
    } catch {
      await onRecordAudit('accounting_report_exported', 'report', accountingMonthlyReport.monthKey, `${monthExpenses.length} gastos`);
      Alert.alert('Reporte contable listo', `Utilidad neta: ${formatCurrency(accountingMonthlyReport.netProfit)}`);
    }
  };

  const exportDigitalPaymentLedgerCsv = async () => {
    const csvRows = [
      ['Alcance', selectedStoreLabel],
      ['Esperado', digitalPaymentLedgerReport.summary.expectedAmount.toFixed(2)],
      ['Recibido', digitalPaymentLedgerReport.summary.receivedAmount.toFixed(2)],
      ['Diferencia', digitalPaymentLedgerReport.summary.variance.toFixed(2)],
      ['Alertas', String(digitalPaymentLedgerReport.summary.issueCount)],
      [],
      [
        'storeId',
        'day',
        'orderId',
        'method',
        'status',
        'expectedAmount',
        'receivedAmount',
        'refundAmount',
        'variance',
        'operationNumber',
        'proofPath',
        'reviewedBy',
        'reviewedAt',
        'issues',
      ],
      ...digitalPaymentLedgerReport.entries.map((entry) => [
        entry.storeId,
        entry.reconciliationDay,
        entry.orderId,
        entry.method,
        entry.status,
        entry.expectedAmount.toFixed(2),
        entry.receivedAmount.toFixed(2),
        entry.refundAmount.toFixed(2),
        (entry.expectedAmount - entry.receivedAmount).toFixed(2),
        entry.operationNumber ?? '',
        entry.proofPath ?? '',
        entry.reviewedBy ?? '',
        entry.reviewedAt ?? '',
        entry.issues.map((issue) => issue.detail).join(' | '),
      ]),
    ];
    const csv = csvRows.map((row) => row.map(escapeCsvValue).join(',')).join('\n');

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir conciliacion financiera',
        fileName: `appmayda-conciliacion-digital-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
      await onRecordAudit(
        'digital_payment_ledger_exported',
        'report',
        'digital-payments',
        `${digitalPaymentLedgerReport.entries.length} pagos digitales`,
      );
    } catch {
      await onRecordAudit(
        'digital_payment_ledger_exported',
        'report',
        'digital-payments',
        `${digitalPaymentLedgerReport.entries.length} pagos digitales`,
      );
      Alert.alert('Conciliacion lista', `${digitalPaymentLedgerReport.entries.length} pagos digitales preparados.`);
    }
  };

  const exportExecutiveBiCsv = async () => {
    const csv = createExecutiveBiCsv(executiveBiReport);

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir BI ejecutivo',
        fileName: `appmayda-bi-ejecutivo-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
      await onRecordAudit(
        'executive_bi_exported',
        'report',
        'executive-bi',
        `${executiveBiReport.summary.orderCount} pedidos · ${executiveBiReport.productCashGenerators.length} productos`,
      );
    } catch {
      await onRecordAudit(
        'executive_bi_exported',
        'report',
        'executive-bi',
        `${executiveBiReport.summary.orderCount} pedidos · ${executiveBiReport.productCashGenerators.length} productos`,
      );
      Alert.alert('BI ejecutivo listo', `Ventas: ${formatCurrency(executiveBiReport.summary.sales)}`);
    }
  };

  const exportSunatComplianceCsv = async () => {
    const csv = [
      createSunatComplianceCsv(sunatComplianceReport),
      '',
      '"exportacion_contable"',
      createSunatAccountingExportCsv(sunatComplianceReport),
    ].join('\n');

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir reporte SUNAT',
        fileName: `appmayda-sunat-${sunatComplianceReport.monthKey}-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
      await onRecordAudit(
        'sunat_compliance_exported',
        'report',
        sunatComplianceReport.monthKey,
        `${sunatComplianceReport.lines.length} comprobantes preparados`,
      );
    } catch {
      await onRecordAudit(
        'sunat_compliance_exported',
        'report',
        sunatComplianceReport.monthKey,
        `${sunatComplianceReport.lines.length} comprobantes preparados`,
      );
      Alert.alert('Reporte SUNAT listo', `${sunatComplianceReport.providerReadiness.readyToSendCount} comprobantes listos para proveedor.`);
    }
  };

  return {
    exportAccountingCsv,
    exportCashClosuresCsv,
    exportDigitalPaymentLedgerCsv,
    exportExecutiveBiCsv,
    exportReport,
    exportSunatComplianceCsv,
    exportSyncDiagnostics,
  };
}
