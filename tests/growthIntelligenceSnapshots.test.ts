import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createBusinessHealthScoreSnapshot,
  createDemandForecastSnapshot,
  createLossShrinkageCases,
  createOperationalSimulationRun,
  createOwnerDecisionRecords,
  createPromotionIntelligenceSnapshot,
} from '../packages/shared/src/utils/growthIntelligenceSnapshots';

test('growth intelligence builders persist promotion and demand context', () => {
  const promotionSnapshot = createPromotionIntelligenceSnapshot({
    report: {
      blocksPromotionChanges: true,
      generatedAt: '2026-05-30T10:00:00.000Z',
      signals: [{
        autoBlockReason: 'Bloqueado por margen minimo.',
        detail: '2x1 deja precio efectivo bajo el minimo.',
        discountAmount: 8,
        id: 'two-for-one-prod-1',
        kind: 'two_for_one',
        label: '2x1 Producto A',
        marginRate: 0.12,
        maxStockToCommit: 4,
        minAllowedPrice: 10,
        revenueFloor: 16,
        status: 'blocked',
        stockAfterPromotion: 3,
        storeId: 'Central',
        target: 'prod-1',
      }],
      summary: {
        activeRuleCount: 1,
        autoBlockedCount: 1,
        blockedCount: 1,
        crmSegmentRuleCount: 0,
        dynamicComboCount: 0,
        hourlyRuleCount: 0,
        readyCount: 0,
        reviewCount: 0,
        segmentCouponCount: 0,
        stockLimitedCount: 1,
        storeScopedRuleCount: 0,
        twoForOneCandidateCount: 1,
        volumeDiscountCandidateCount: 0,
        weekdayRuleCount: 0,
      },
    },
    storeId: 'Central',
  });

  assert.equal(promotionSnapshot.storeId, 'central');
  assert.equal(promotionSnapshot.blocksPromotionChanges, true);
  assert.equal(promotionSnapshot.summary.autoBlockedCount, 1);

  const demandSnapshot = createDemandForecastSnapshot({
    calendarEvents: [{
      dateKey: '2026-06-01',
      demandMultiplier: 1.4,
      kind: 'campaign',
      label: 'Campana quincena',
    }],
    report: {
      generatedAt: '2026-05-30T10:00:00.000Z',
      lines: [{
        dateKey: '2026-06-01',
        dayOfWeek: 1,
        dayLabel: 'Lun',
        expectedDemand: 12,
        factors: ['Campana quincena'],
        productId: 'prod-1',
        productName: 'Producto A',
        recommendedPurchaseQuantity: 20,
        risk: 'critical',
        stockAfterDemand: 0,
      }],
      summary: {
        criticalStockoutCount: 1,
        forecastDays: 7,
        peakDateKey: '2026-06-01',
        peakDemand: 12,
        recommendedPurchaseQuantity: 20,
        staffingHint: 'Refuerzo fuerte Lun 1',
        warningCount: 0,
      },
    },
    storeId: 'Central',
    weather: 'lluvia',
  });

  assert.equal(demandSnapshot.forecastDays, 7);
  assert.equal(demandSnapshot.weather, 'lluvia');
  assert.equal(demandSnapshot.calendarEvents[0]?.kind, 'campaign');
});

test('growth intelligence builders turn reports into auditable records', () => {
  const lossCases = createLossShrinkageCases({
    report: {
      generatedAt: '2026-05-30T11:00:00.000Z',
      lines: [{
        action: 'Recontar caja y documentar motivo.',
        amount: 35,
        evidence: 'Faltante de caja.',
        id: 'cash-2026-05-30',
        lossType: 'internal_theft_risk',
        responsible: 'Caja',
        rootCause: 'Faltante de caja o riesgo interno.',
        title: 'Caja 2026-05-30',
      }],
      summary: {
        cashLossAmount: 35,
        discountLossAmount: 0,
        lossTypeCount: 1,
        operationalLossAmount: 0,
        stockLossAmount: 0,
        totalLossAmount: 35,
        topRootCause: 'Faltante de caja o riesgo interno.',
      },
    },
    storeId: 'Norte',
  });

  assert.equal(lossCases[0]?.id, 'loss-case-norte-cash-2026-05-30');
  assert.equal(lossCases[0]?.status, 'open');
  assert.equal(lossCases[0]?.metadata.source, 'loss_shrinkage_report');

  const decisions = createOwnerDecisionRecords({
    report: {
      decisions: [{
        createdAt: '2026-05-30T09:00:00.000Z',
        decisionType: 'promotion_approval',
        entityId: 'promo-1',
        expectedImpact: 'Generar demanda sin romper margen ni stock.',
        financialImpact: 120,
        id: 'audit-promo-1',
        outcomeDetail: 'Pendiente de medir resultado posterior.',
        outcomeStatus: 'pending',
        reason: 'Campana por quincena.',
        responsible: 'owner@appmayda.test',
        title: 'Aprobar promocion',
      }],
      generatedAt: '2026-05-30T11:00:00.000Z',
      summary: {
        decisionCount: 1,
        financialImpact: 120,
        pendingCount: 1,
        promotionDecisionCount: 1,
        riskDecisionCount: 0,
        watchingCount: 0,
      },
    },
    storeId: 'Norte',
  });

  assert.equal(decisions[0]?.id, 'owner-decision-norte-audit-promo-1');
  assert.equal(decisions[0]?.reviewedAt, undefined);
});

test('growth intelligence builders preserve simulations and health score snapshots', () => {
  const simulationRun = createOperationalSimulationRun({
    generatedAt: '2026-05-30T12:00:00.000Z',
    generatedBy: 'owner@appmayda.test',
    input: {
      priceChangePercent: -10,
    },
    report: {
      scenarios: [{
        assumption: 'Bajar precio 10%',
        cashImpact: 0,
        id: 'scenario-price-prod-1',
        kind: 'price_change',
        marginAfter: 0.12,
        marginBefore: 0.28,
        recommendation: 'No ejecutar sin subir precio sugerido.',
        risk: 'red',
        stockImpact: 0,
        title: 'Bajar precio',
      }],
      summary: {
        cashAtRisk: 0,
        marginRiskCount: 1,
        redRiskCount: 1,
        scenarioCount: 1,
        stockUnitsMoved: 0,
        yellowRiskCount: 0,
      },
    },
    storeId: 'Norte',
  });

  assert.equal(simulationRun.risk, 'red');
  assert.equal(simulationRun.scenarioType, 'mixed');
  assert.equal(simulationRun.generatedBy, 'owner@appmayda.test');

  const healthSnapshot = createBusinessHealthScoreSnapshot({
    report: {
      generatedAt: '2026-05-30T12:00:00.000Z',
      headline: 'Negocio estable con frentes que requieren seguimiento hoy.',
      score: 76,
      signals: [{
        detail: '1 alerta de pagos.',
        key: 'payments',
        label: 'Pagos',
        score: 70,
        tone: 'yellow',
      }],
      summary: {
        criticalSignalCount: 0,
        strongestSignal: 'payments',
        warningSignalCount: 1,
        weakestSignal: 'payments',
      },
      tone: 'yellow',
    },
    storeId: 'Norte',
  });

  assert.equal(healthSnapshot.id, 'business-health-norte-2026-05-30');
  assert.equal(healthSnapshot.score, 76);
  assert.equal(healthSnapshot.tone, 'yellow');
});
