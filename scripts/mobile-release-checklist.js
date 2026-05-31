const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const failures = [];

const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(rootDir, relativePath), 'utf8'));
const readFile = (relativePath) => fs.readFileSync(path.join(rootDir, relativePath), 'utf8');

const assert = (condition, message) => {
  if (!condition) {
    failures.push(message);
  }
};

const getPlugin = (plugins, pluginName) =>
  plugins.find((plugin) => Array.isArray(plugin) ? plugin[0] === pluginName : plugin === pluginName);

const customerAppJson = readJson('app.json');
const adminAppJson = readJson('apps/admin-app/app.json');
const packageJson = readJson('package.json');
const mobileChecklist = readFile('docs/mobile-release-checklist.md');
const releaseChecklist = readFile('docs/release-checklist.md');
const clientCheckoutFlow = readFile('.maestro/client-checkout.yaml');
const clientNetworkFlow = readFile('.maestro/client-offline-online.yaml');
const adminLoginFlow = readFile('.maestro/admin-login.yaml');
const mobileEvidenceTemplatePath = 'docs/mobile-real-test-evidence.example.json';
const mobileEvidenceScriptPath = 'scripts/check-mobile-evidence.js';

const customerPlugins = customerAppJson.expo?.plugins ?? [];
const adminPlugins = adminAppJson.expo?.plugins ?? [];
const imagePickerPlugin = getPlugin(customerPlugins, 'expo-image-picker');

assert(getPlugin(customerPlugins, 'expo-secure-store'), 'Cliente debe declarar expo-secure-store.');
assert(getPlugin(adminPlugins, 'expo-secure-store'), 'Admin debe declarar expo-secure-store.');
assert(Array.isArray(imagePickerPlugin), 'Cliente debe declarar expo-image-picker con permisos explicitos.');
assert(/comprobantes de pago/i.test(String(imagePickerPlugin?.[1]?.photosPermission ?? '')), 'Permiso de fotos debe mencionar comprobantes de pago.');
assert(imagePickerPlugin?.[1]?.cameraPermission === false, 'Cliente no debe pedir camara para comprobantes.');
assert(imagePickerPlugin?.[1]?.microphonePermission === false, 'Cliente no debe pedir microfono.');
assert(customerAppJson.expo?.android?.edgeToEdgeEnabled === true, 'Cliente debe tener edge-to-edge activado para validarlo en Android.');
assert(adminAppJson.expo?.android?.edgeToEdgeEnabled === true, 'Admin debe tener edge-to-edge activado para validarlo en Android.');

[
  'Android fisico',
  'Evidencia obligatoria',
  'SecureStore',
  'WhatsApp',
  'ID del build',
  'captura',
  'sin conexion',
  'online',
  'teclado',
  'edge-to-edge',
  'comprobante',
  'modelo del dispositivo',
  'resultado Maestro',
  'version de Android',
  'video',
].forEach((token) => {
  assert(mobileChecklist.includes(token), `Checklist mobile debe cubrir ${token}.`);
});

assert(
  /mobile-release-checklist\.md/.test(releaseChecklist),
  'docs/release-checklist.md debe enlazar la checklist mobile real.',
);
assert(packageJson.scripts?.['mobile:e2e:check'] === 'node scripts/check-mobile-e2e.js', 'Debe existir mobile:e2e:check.');
assert(packageJson.scripts?.['mobile:evidence'] === 'node scripts/check-mobile-evidence.js', 'Debe existir mobile:evidence.');
assert(packageJson.scripts?.['mobile:e2e:client']?.includes('maestro test'), 'Debe existir mobile:e2e:client.');
assert(packageJson.scripts?.['mobile:e2e:admin']?.includes('maestro test'), 'Debe existir mobile:e2e:admin.');
assert(fs.existsSync(path.join(rootDir, mobileEvidenceScriptPath)), 'Debe existir scripts/check-mobile-evidence.js.');
assert(fs.existsSync(path.join(rootDir, mobileEvidenceTemplatePath)), 'Debe existir plantilla de evidencia mobile real.');
assert(packageJson.scripts?.['release:preflight']?.includes('npm run mobile:e2e:check'), 'release:preflight debe incluir mobile:e2e:check.');
assert(packageJson.scripts?.['release:preflight']?.includes('npm run mobile:evidence'), 'release:preflight debe incluir mobile:evidence.');
assert(/\.maestro\/client-checkout\.yaml/.test(mobileChecklist), 'Checklist mobile debe enlazar flujo Maestro cliente.');
assert(/\.maestro\/admin-login\.yaml/.test(mobileChecklist), 'Checklist mobile debe enlazar flujo Maestro admin.');
assert(/mobile-real-test-evidence\.json/.test(mobileChecklist), 'Checklist mobile debe pedir evidencia JSON real.');
assert(/addMedia/.test(clientCheckoutFlow) && /payment-proof-pick-button/.test(clientCheckoutFlow), 'Maestro cliente debe cubrir comprobante.');
assert(/setAirplaneMode: enabled/.test(clientNetworkFlow) && /Sin conexion/.test(clientNetworkFlow), 'Maestro cliente debe cubrir offline/online.');
assert(/admin-observability-strip/.test(adminLoginFlow), 'Maestro admin debe validar franja de observabilidad.');

if (failures.length > 0) {
  console.error('Mobile release checklist check failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log('Mobile release checklist check passed. Ejecuta docs/mobile-release-checklist.md en Android fisico antes de publicar.');
