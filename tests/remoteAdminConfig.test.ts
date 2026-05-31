import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildAdminRemoteConfigSummary,
  defaultAdminRemoteConfig,
  isAdminRemoteFeatureEnabled,
  normalizeAdminRemoteConfig,
} from '../packages/shared/src/utils/remoteAdminConfig';

test('remote admin config normalizes thresholds and feature flags', () => {
  const config = normalizeAdminRemoteConfig({
    cashRules: {
      cashDifferenceReviewAmount: -5,
      requireOpenShiftForPos: false,
    },
    featureFlags: {
      pos_quick_sale: false,
    },
    pricingRules: {
      minimumMarginRate: 0.35,
    },
    storeId: 'miraflores',
  });

  assert.equal(config.storeId, 'miraflores');
  assert.equal(config.cashRules.cashDifferenceReviewAmount, 0);
  assert.equal(config.cashRules.requireOpenShiftForPos, false);
  assert.equal(config.pricingRules.minimumMarginRate, 0.35);
  assert.equal(isAdminRemoteFeatureEnabled(config, 'pos_quick_sale'), false);
  assert.equal(isAdminRemoteFeatureEnabled(config, 'barcode_scanning'), true);
});

test('remote admin config summary highlights active flags and review rules', () => {
  const summary = buildAdminRemoteConfigSummary(defaultAdminRemoteConfig());

  assert.equal(summary.summary.activeFeatureCount, summary.summary.totalFeatureCount);
  assert.equal(summary.summary.reviewRuleCount, 0);
  assert.equal(summary.lines.some((line) => line.id === 'cash'), true);
});
