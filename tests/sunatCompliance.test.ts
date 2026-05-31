import assert from 'node:assert/strict';
import test from 'node:test';

import type { SunatTaxableOrder } from '../packages/shared/src/utils/sunatCompliance';
import {
  buildSunatComplianceReport,
  createSunatAccountingExportCsv,
  createSunatComplianceCsv,
  inferCustomerTaxDocumentType,
} from '../packages/shared/src/utils/sunatCompliance';

const baseOrder: SunatTaxableOrder = {
  createdAt: '2026-05-27T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-SUNAT-1',
  items: [{ price: 118, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  storeId: 'main',
  total: 118,
};

test('SUNAT compliance prepares boletas, facturas and tax totals', () => {
  const report = buildSunatComplianceReport({
    monthDate: new Date('2026-05-27T12:00:00.000Z'),
    now: new Date('2026-05-27T12:00:00.000Z'),
    orders: [
      { ...baseOrder, customerDocumentNumber: '12345678', id: 'MYD-SUNAT-1' },
      { ...baseOrder, customerDocumentNumber: '20123456789', id: 'MYD-SUNAT-2', sunatDocumentType: 'factura' },
      { ...baseOrder, id: 'MYD-SUNAT-3', status: 'cancelled' },
    ],
  });
  const csv = createSunatComplianceCsv(report);
  const accountingCsv = createSunatAccountingExportCsv(report);

  assert.equal(inferCustomerTaxDocumentType('20123456789'), 'ruc');
  assert.equal(report.summary.boletaCount, 2);
  assert.equal(report.summary.facturaCount, 1);
  assert.equal(report.summary.taxableAmount, 300);
  assert.equal(report.summary.igvAmount, 54);
  assert.equal(report.summary.exportReadyCount, 2);
  assert.equal(report.lines[0].series, 'B001');
  assert.equal(report.lines[0].documentNumber, 'B001-00000001');
  assert.equal(report.providerReadiness.readyToSendCount, 2);
  assert.equal(report.creditNoteCandidates.length, 1);
  assert.match(csv, /MYD-SUNAT-2/);
  assert.match(csv, /correlativo/);
  assert.match(accountingCsv, /base_imponible/);
  assert.doesNotMatch(accountingCsv, /MYD-SUNAT-3/);
});
