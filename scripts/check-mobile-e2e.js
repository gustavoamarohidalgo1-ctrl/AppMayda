const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const failures = [];

const readFile = (relativePath) => fs.readFileSync(path.join(rootDir, relativePath), 'utf8');
const readJson = (relativePath) => JSON.parse(readFile(relativePath));

const assert = (condition, message) => {
  if (!condition) {
    failures.push(message);
  }
};

const assertIncludes = (content, token, label) => {
  assert(content.includes(token), `${label} debe incluir ${token}.`);
};

const packageJson = readJson('package.json');
const clientAppJson = readJson('app.json');
const adminAppJson = readJson('apps/admin-app/app.json');

const clientFlowPath = '.maestro/client-checkout.yaml';
const clientNetworkFlowPath = '.maestro/client-offline-online.yaml';
const adminFlowPath = '.maestro/admin-login.yaml';
const maestroReadmePath = '.maestro/README.md';

[
  clientFlowPath,
  clientNetworkFlowPath,
  adminFlowPath,
  maestroReadmePath,
].forEach((relativePath) => {
  assert(fs.existsSync(path.join(rootDir, relativePath)), `${relativePath} debe existir.`);
});

const clientFlow = fs.existsSync(path.join(rootDir, clientFlowPath)) ? readFile(clientFlowPath) : '';
const clientNetworkFlow = fs.existsSync(path.join(rootDir, clientNetworkFlowPath)) ? readFile(clientNetworkFlowPath) : '';
const adminFlow = fs.existsSync(path.join(rootDir, adminFlowPath)) ? readFile(adminFlowPath) : '';
const maestroReadme = fs.existsSync(path.join(rootDir, maestroReadmePath)) ? readFile(maestroReadmePath) : '';

const clientAppId = clientAppJson.expo?.android?.package;
const adminAppId = adminAppJson.expo?.android?.package;

assertIncludes(clientFlow, `appId: ${clientAppId}`, 'Flow cliente checkout');
assertIncludes(clientNetworkFlow, `appId: ${clientAppId}`, 'Flow cliente offline/online');
assertIncludes(adminFlow, `appId: ${adminAppId}`, 'Flow admin login');

[
  'add-product-p-001',
  'tab-cart',
  'cart-continue-button',
  'checkout-name-input',
  'checkout-phone-input',
  'checkout-address-input',
  'checkout-payment-method-yape',
  'checkout-payment-timing-now',
  'payment-operation-number-input',
  'payment-proof-pick-button',
  'payment-proof-status',
  'checkout-submit-button',
  'addMedia',
].forEach((token) => {
  assertIncludes(clientFlow, token, 'Flow cliente checkout');
});

[
  'setAirplaneMode: enabled',
  'setAirplaneMode: disabled',
  'Sin conexion',
].forEach((token) => {
  assertIncludes(clientNetworkFlow, token, 'Flow cliente offline/online');
});

[
  'admin-local-pin-input',
  'admin-login-submit-button',
  'admin-observability-strip',
].forEach((token) => {
  assertIncludes(adminFlow, token, 'Flow admin login');
});

[
  'npm run mobile:e2e:check',
  'npm run mobile:e2e:client',
  'npm run mobile:e2e:admin',
  'com.appmayda.cliente',
  'com.appmayda.admin',
].forEach((token) => {
  assertIncludes(maestroReadme, token, 'README Maestro');
});

assert(packageJson.scripts?.['mobile:e2e:check'] === 'node scripts/check-mobile-e2e.js', 'package.json debe exponer mobile:e2e:check.');
assert(packageJson.scripts?.['mobile:e2e:client']?.includes('maestro test .maestro/client-checkout.yaml'), 'package.json debe exponer mobile:e2e:client.');
assert(packageJson.scripts?.['mobile:e2e:admin'] === 'maestro test .maestro/admin-login.yaml', 'package.json debe exponer mobile:e2e:admin.');
assert(packageJson.scripts?.['release:preflight']?.includes('npm run mobile:e2e:check'), 'release:preflight debe incluir mobile:e2e:check.');

if (failures.length > 0) {
  console.error('Mobile E2E check failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log('Mobile E2E check passed. Ejecuta Maestro en Android fisico/emulador antes de publicar.');
