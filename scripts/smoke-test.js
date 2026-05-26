const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const readFile = (relativePath) => fs.readFileSync(path.join(rootDir, relativePath), 'utf8');
const failures = [];

const expectContent = (label, source, patterns) => {
  patterns.forEach((pattern) => {
    if (!pattern.test(source)) {
      failures.push(`${label}: falta ${pattern}.`);
    }
  });
};

const app = readFile('App.tsx');
const customerShell = readFile('src/components/customer/CustomerAppShell.tsx');
const customerCartScreen = readFile('src/screens/customer/CartScreen.tsx');
const customerCheckoutScreen = readFile('src/screens/customer/CheckoutScreen.tsx');
const customerCheckoutPanels = readFile('src/components/customer/CheckoutPanels.tsx');
const adminApp = readFile('apps/admin-app/src/AdminApp.tsx');
const adminDashboardModule = readFile('apps/admin-app/src/modules/DashboardModule.tsx');
const adminProductsModule = readFile('apps/admin-app/src/modules/ProductsModule.tsx');
const adminSyncPanels = readFile('apps/admin-app/src/components/sync/SyncPanels.tsx');
const adminInventoryComponents = readFile('apps/admin-app/src/components/inventory/InventoryComponents.tsx');
const clientSurface = [
  app,
  customerShell,
  customerCartScreen,
  customerCheckoutScreen,
  customerCheckoutPanels,
].join('\n');
const adminSurface = [
  adminApp,
  adminDashboardModule,
  adminProductsModule,
  adminSyncPanels,
  adminInventoryComponents,
].join('\n');
const packageJson = JSON.parse(readFile('package.json'));
const easJson = JSON.parse(readFile('eas.json'));

expectContent('cliente', clientSurface, [
  /renderCatalog/,
  /renderCart/,
  /renderCheckout/,
  /renderOrders/,
  /SuccessScreen/,
  /CouponBox/,
  /AddressBookPanel/,
  /repeatOrder/,
  /testID="tab-cart"/,
]);

expectContent('admin', adminSurface, [
  /Dashboard/,
  /Products/,
  /Orders/,
  /SyncDiagnosticsPanel/,
  /InventoryReconciliationPanel/,
  /RealtimeStatusPanel/,
]);

[
  'validate',
  'release:env',
  'release:migrations',
  'e2e:build',
  'e2e:web',
  'e2e:visual',
  'smoke',
  'release:preflight',
  'admin:typecheck',
].forEach((scriptName) => {
  if (!packageJson.scripts?.[scriptName]) {
    failures.push(`package.json no define npm run ${scriptName}.`);
  }
});

[
  'playwright.config.ts',
  'e2e/client.spec.ts',
  'e2e/admin.spec.ts',
  'e2e/visual-smoke.spec.ts',
].forEach((relativePath) => {
  if (!fs.existsSync(path.join(rootDir, relativePath))) {
    failures.push(`Falta ${relativePath} para pruebas E2E.`);
  }
});

if (easJson.build?.production?.android?.buildType !== 'app-bundle') {
  failures.push('eas.json production debe generar Android app-bundle.');
}

if (easJson.build?.production?.channel !== 'production') {
  failures.push('eas.json production debe publicar en channel production.');
}

if (failures.length > 0) {
  console.error('Smoke test failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log('Smoke test passed for cliente, admin and release wiring.');
