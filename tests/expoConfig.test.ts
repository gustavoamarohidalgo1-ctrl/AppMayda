import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rootDir = path.resolve(__dirname, '..', '..');
const appConfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'app.json'), 'utf8')) as {
  expo?: {
    plugins?: unknown[];
  };
};

test('customer app config declares image picker permissions for payment proofs only', () => {
  const plugins = appConfig.expo?.plugins ?? [];
  const imagePickerPlugin = plugins.find(
    (plugin): plugin is [string, Record<string, unknown>] =>
      Array.isArray(plugin) && plugin[0] === 'expo-image-picker',
  );

  assert.ok(imagePickerPlugin);
  assert.match(String(imagePickerPlugin[1].photosPermission), /comprobantes de pago/);
  assert.equal(imagePickerPlugin[1].cameraPermission, false);
  assert.equal(imagePickerPlugin[1].microphonePermission, false);
});
