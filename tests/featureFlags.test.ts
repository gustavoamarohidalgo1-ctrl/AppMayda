import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFeatureFlagReport,
  createFeatureFlagReportFromRules,
  normalizeAppEnvironment,
  parseFeatureFlagConfig,
  resolveFeatureFlag,
  resolveFeatureFlagFromRules,
} from '../packages/shared/src/utils/featureFlags';

test('feature flags can be disabled from compact public env config', () => {
  const config = parseFeatureFlagConfig('advanced_promotions=false,financial_reconciliation=on,unknown=true');

  assert.equal(config.advanced_promotions, false);
  assert.equal(config.financial_reconciliation, true);
  assert.equal('unknown' in config, false);
});

test('feature flags support environment, role, store and user rollout rules', () => {
  const config = parseFeatureFlagConfig(JSON.stringify({
    cash_close_v2: {
      enabled: true,
      environments: ['staging'],
      roles: ['owner'],
      storeIds: ['main'],
      userEmails: ['dueno@mayda.local'],
    },
  }));

  assert.equal(
    resolveFeatureFlag(config, 'cash_close_v2', {
      environment: 'staging',
      role: 'owner',
      storeId: 'main',
      userEmail: 'dueno@mayda.local',
    }).enabled,
    true,
  );
  assert.equal(
    resolveFeatureFlag(config, 'cash_close_v2', {
      environment: 'production',
      role: 'owner',
      storeId: 'main',
      userEmail: 'dueno@mayda.local',
    }).enabled,
    false,
  );
  assert.match(
    resolveFeatureFlag(config, 'cash_close_v2', {
      environment: 'staging',
      role: 'cashier',
      storeId: 'main',
      userEmail: 'caja@mayda.local',
    }).reason,
    /Rol fuera/,
  );
});

test('feature flag report explains active and blocked flags for the current context', () => {
  const report = createFeatureFlagReport(
    { audit_center: false },
    {
      environment: normalizeAppEnvironment('production'),
      role: 'owner',
      storeId: 'main',
      userEmail: 'dueno@mayda.local',
    },
  );

  assert.equal(report.some((line) => line.key === 'audit_center' && !line.enabled), true);
  assert.equal(report.some((line) => line.key === 'strict_remote_sync' && line.enabled), true);
  assert.equal(report.some((line) => line.key === 'pos' && line.enabled), true);
  assert.equal(report.some((line) => line.key === 'whatsapp' && line.enabled), true);
});

test('feature flag rules can target a specific role store and user', () => {
  const rules = [
    {
      enabled: false,
      id: 'flag-pos-sur-seller',
      key: 'pos' as const,
      priority: 10,
      reason: 'POS en piloto solo para caja.',
      roles: ['seller' as const],
      storeIds: ['sur'],
    },
    {
      enabled: true,
      id: 'flag-whatsapp-owner',
      key: 'whatsapp' as const,
      priority: 20,
      userEmails: ['dueno@mayda.local'],
    },
  ];

  assert.equal(
    resolveFeatureFlagFromRules(rules, 'pos', {
      environment: 'production',
      role: 'seller',
      storeId: 'sur',
      userEmail: 'seller@mayda.local',
    }).enabled,
    false,
  );
  assert.match(
    resolveFeatureFlagFromRules(rules, 'pos', {
      environment: 'production',
      role: 'seller',
      storeId: 'sur',
      userEmail: 'seller@mayda.local',
    }).reason,
    /piloto/,
  );
  assert.equal(
    createFeatureFlagReportFromRules(rules, {
      environment: 'production',
      role: 'owner',
      storeId: 'main',
      userEmail: 'dueno@mayda.local',
    }).some((line) => line.key === 'whatsapp' && line.enabled),
    true,
  );
});
