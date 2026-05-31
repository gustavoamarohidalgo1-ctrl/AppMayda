import { expect, test, type Page } from '@playwright/test';
import {
  acceptDialogs,
  e2eAdminPaymentProofOrder,
  e2ePaymentProofImageBase64,
  seedAdminStorage,
} from './fixtures';

type AdminPaymentApprovalState = {
  auditApprovalActions: string[];
  auditNotes: Array<string | null>;
  confirmedAuditCount: number;
  historyNotes: string[];
  historyStatuses: string[];
  paymentStatus?: string;
};

const readAdminPaymentApprovalState = async (page: Page, orderId: string) =>
  page.evaluate((targetOrderId): AdminPaymentApprovalState => {
    const orders = JSON.parse(window.localStorage.getItem('@appmayda/admin-orders') ?? '[]') as Array<{
      id?: string;
      paymentStatus?: string;
    }>;
    const history = JSON.parse(window.localStorage.getItem('@appmayda/admin-order-payment-history') ?? '[]') as Array<{
      nextPaymentStatus?: string;
      note?: string;
      orderId?: string;
    }>;
    const auditEvents = JSON.parse(window.localStorage.getItem('@appmayda/audit-events') ?? '[]') as Array<{
      action?: string;
      entityId?: string;
      metadata?: {
        approval_action?: string;
        note?: string | null;
      };
    }>;
    const orderAuditEvents = auditEvents.filter((event) => event.entityId === targetOrderId);

    return {
      auditApprovalActions: orderAuditEvents
        .map((event) => event.metadata?.approval_action)
        .filter((value): value is string => Boolean(value)),
      auditNotes: orderAuditEvents.map((event) => event.metadata?.note ?? null),
      confirmedAuditCount: orderAuditEvents.filter((event) => event.action === 'change_payment_status_confirmed').length,
      historyNotes: history
        .filter((event) => event.orderId === targetOrderId)
        .map((event) => event.note ?? ''),
      historyStatuses: history
        .filter((event) => event.orderId === targetOrderId)
        .map((event) => event.nextPaymentStatus ?? ''),
      paymentStatus: orders.find((order) => order.id === targetOrderId)?.paymentStatus,
    };
  }, orderId);

test.beforeEach(async ({ page }) => {
  acceptDialogs(page);
});

test('admin inicia sesion local, cambia estado de pedido y revisa inventario', async ({ page }) => {
  await seedAdminStorage(page);
  await page.goto('/');

  await expect(page.getByText('Mayda Admin')).toBeVisible();
  await page.getByTestId('admin-local-pin-input').fill('2468');
  await page.getByTestId('admin-login-submit-button').click();

  await expect(page.getByText('Panel local - Dueno')).toBeVisible();
  await expect(page.getByTestId('admin-observability-strip')).toContainText('Estado operativo');
  await expect(page.getByTestId('admin-outbox-queue-panel')).toContainText('Cola outbox');
  await page.getByTestId('admin-tab-orders').click();
  await expect(page.getByTestId('admin-order-card-MYD-E2E-ADMIN')).toBeVisible();
  await expect(page.getByTestId('admin-order-card-MYD-E2E-ADMIN')).toContainText('Pendiente');

  await page.getByTestId('admin-order-MYD-E2E-ADMIN-next-status').click();
  await expect(page.getByTestId('admin-order-card-MYD-E2E-ADMIN')).toContainText('Confirmado');

  await page.getByTestId('admin-tab-products').click();
  await expect(page.getByTestId('admin-inventory-reconciliation-panel')).toBeVisible();
  await expect(page.getByText('Stock local, Supabase y movimientos')).toBeVisible();
});

test('admin revisa comprobante de pago adjunto desde pedidos', async ({ page }) => {
  await seedAdminStorage(page, { orders: [e2eAdminPaymentProofOrder] });
  await page.route('https://cdn.example.test/**', async (route) => {
    await route.fulfill({
      body: Buffer.from(e2ePaymentProofImageBase64, 'base64'),
      contentType: 'image/png',
      status: 200,
    });
  });
  await page.goto('/');

  await expect(page.getByText('Mayda Admin')).toBeVisible();
  await page.getByTestId('admin-local-pin-input').fill('2468');
  await page.getByTestId('admin-login-submit-button').click();

  await expect(page.getByText('Panel local - Dueno')).toBeVisible();
  await page.getByTestId('admin-tab-orders').click();
  await expect(page.getByTestId('admin-order-card-MYD-E2E-PROOF-ADMIN')).toBeVisible();
  await expect(page.getByTestId('admin-order-MYD-E2E-PROOF-ADMIN-payment-proof-panel')).toContainText('Comprobante');
  await expect(page.getByTestId('admin-order-MYD-E2E-PROOF-ADMIN-payment-operation')).toContainText('Operacion 845219');
  await expect(page.getByTestId('admin-order-MYD-E2E-PROOF-ADMIN-payment-proof-open')).toContainText('Abrir imagen');

  await page.getByTestId('admin-order-MYD-E2E-PROOF-ADMIN-payment-review-note').fill(
    'Operacion 845219 validada contra comprobante Yape.',
  );
  await page.getByTestId('admin-order-MYD-E2E-PROOF-ADMIN-payment-approve-button').click();
  await expect(page.getByTestId('strong-confirmation-modal')).toContainText('CAMBIAR PAGO MYD-E2E-PROOF-ADMIN');
  await page.getByTestId('strong-confirmation-input').fill('CAMBIAR PAGO MYD-E2E-PROOF-ADMIN');
  await page.getByTestId('strong-confirmation-submit-button').click();

  await expect(page.getByTestId('admin-order-card-MYD-E2E-PROOF-ADMIN')).toContainText('Pago verificado');
  await expect.poll(() => readAdminPaymentApprovalState(page, 'MYD-E2E-PROOF-ADMIN')).toMatchObject({
    auditApprovalActions: expect.arrayContaining(['paid']),
    auditNotes: expect.arrayContaining(['Operacion 845219 validada contra comprobante Yape.']),
    confirmedAuditCount: 1,
    historyNotes: expect.arrayContaining(['Operacion 845219 validada contra comprobante Yape.']),
    historyStatuses: expect.arrayContaining(['verified']),
    paymentStatus: 'verified',
  });
});

[
  {
    hiddenTabs: ['reports', 'finance', 'backup', 'team', 'promotions'],
    label: 'Vendedor',
    role: 'seller' as const,
    visibleTabs: ['dashboard', 'pos', 'orders', 'products', 'purchases', 'customers'],
  },
  {
    hiddenTabs: ['purchases', 'customers', 'reports', 'backup', 'team', 'promotions'],
    label: 'Cajero',
    role: 'cashier' as const,
    visibleTabs: ['dashboard', 'pos', 'orders', 'products', 'finance'],
  },
  {
    hiddenTabs: ['pos', 'products', 'purchases', 'customers', 'reports', 'finance', 'backup', 'team', 'promotions'],
    label: 'Repartidor',
    role: 'courier' as const,
    visibleTabs: ['dashboard', 'orders'],
  },
].forEach(({ hiddenTabs, label, role, visibleTabs }) => {
  test(`admin rol ${role} ve solo tabs permitidos`, async ({ page }) => {
    await seedAdminStorage(page, { role });
    await page.goto('/');

    await expect(page.getByText(`Panel local - ${label}`)).toBeVisible();

    for (const tab of visibleTabs) {
      await expect(page.getByTestId(`admin-tab-${tab}`)).toBeVisible();
    }

    for (const tab of hiddenTabs) {
      await expect(page.getByTestId(`admin-tab-${tab}`)).toHaveCount(0);
    }
  });
});
