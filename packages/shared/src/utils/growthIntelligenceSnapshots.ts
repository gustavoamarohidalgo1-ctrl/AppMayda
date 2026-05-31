import type { AdvancedPromotionReport } from './advancedPromotions';
import type {
  DemandForecastCalendarEvent,
  DemandForecastReport,
  DemandWeatherSignal,
} from './demandForecast';
import type { LossShrinkageLine, LossShrinkageReport } from './lossShrinkage';
import { normalizeStoreId } from './multiStore';
import type {
  OperationalDecisionKind,
  OperationalDecisionRisk,
  OperationalDecisionSimulationReport,
} from './operationalDecisionSimulator';
import type { BusinessHealthScoreReport } from './businessHealthScore';
import type {
  OwnerDecisionBookReport,
  OwnerDecisionLine,
} from './ownerDecisionBook';

export type PromotionIntelligenceSnapshot = {
  blocksPromotionChanges: boolean;
  generatedAt: string;
  id: string;
  signals: AdvancedPromotionReport['signals'];
  storeId: string;
  summary: AdvancedPromotionReport['summary'];
};

export type DemandForecastSnapshot = {
  calendarEvents: DemandForecastCalendarEvent[];
  forecastDays: number;
  generatedAt: string;
  id: string;
  lines: DemandForecastReport['lines'];
  storeId: string;
  summary: DemandForecastReport['summary'];
  weather: DemandWeatherSignal;
};

export type LossShrinkageCaseStatus = 'ignored' | 'open' | 'resolved' | 'reviewed';

export type LossShrinkageCase = Omit<LossShrinkageLine, 'id'> & {
  createdAt: string;
  id: string;
  metadata: Record<string, unknown>;
  sourceId: string;
  status: LossShrinkageCaseStatus;
  storeId: string;
  updatedAt: string;
};

export type OwnerDecisionRecord = Omit<OwnerDecisionLine, 'createdAt'> & {
  decidedAt: string;
  metadata: Record<string, unknown>;
  reviewedAt?: string;
  storeId: string;
};

export type OperationalSimulationScenarioType = OperationalDecisionKind | 'mixed';

export type OperationalSimulationRun = {
  generatedAt: string;
  generatedBy?: string;
  id: string;
  input: Record<string, unknown>;
  result: OperationalDecisionSimulationReport;
  risk: OperationalDecisionRisk;
  scenarioType: OperationalSimulationScenarioType;
  storeId: string;
  title: string;
};

export type BusinessHealthScoreSnapshot = {
  businessDate: string;
  generatedAt: string;
  headline: string;
  id: string;
  score: number;
  signals: BusinessHealthScoreReport['signals'];
  storeId: string;
  summary: BusinessHealthScoreReport['summary'];
  tone: BusinessHealthScoreReport['tone'];
};

const sanitizeKeyPart = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

const timestampKey = (value: string) =>
  value.replace(/[^0-9a-zA-Z]+/g, '').slice(0, 20) || Date.now().toString(36);

const toDateKey = (value: string) => {
  const timestamp = Date.parse(value);
  const date = Number.isNaN(timestamp) ? new Date() : new Date(timestamp);

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const getSimulationRisk = (report: OperationalDecisionSimulationReport): OperationalDecisionRisk => {
  if (report.summary.redRiskCount > 0) {
    return 'red';
  }

  if (report.summary.yellowRiskCount > 0 || report.summary.marginRiskCount > 0) {
    return 'yellow';
  }

  return 'green';
};

const getOwnerDecisionReviewDate = (decision: Pick<OwnerDecisionLine, 'createdAt' | 'outcomeStatus'>) => {
  if (decision.outcomeStatus === 'pending') {
    return undefined;
  }

  return decision.createdAt;
};

export const createPromotionIntelligenceSnapshot = ({
  id,
  report,
  storeId,
}: {
  id?: string;
  report: AdvancedPromotionReport;
  storeId?: string;
}): PromotionIntelligenceSnapshot => {
  const normalizedStoreId = normalizeStoreId(storeId);

  return {
    blocksPromotionChanges: report.blocksPromotionChanges,
    generatedAt: report.generatedAt,
    id: id ?? `promo-intel-${normalizedStoreId}-${timestampKey(report.generatedAt)}`,
    signals: report.signals,
    storeId: normalizedStoreId,
    summary: report.summary,
  };
};

export const createDemandForecastSnapshot = ({
  calendarEvents = [],
  id,
  report,
  storeId,
  weather = 'normal',
}: {
  calendarEvents?: DemandForecastCalendarEvent[];
  id?: string;
  report: DemandForecastReport;
  storeId?: string;
  weather?: DemandWeatherSignal;
}): DemandForecastSnapshot => {
  const normalizedStoreId = normalizeStoreId(storeId);

  return {
    calendarEvents,
    forecastDays: report.summary.forecastDays,
    generatedAt: report.generatedAt,
    id: id ?? `demand-forecast-${normalizedStoreId}-${timestampKey(report.generatedAt)}`,
    lines: report.lines,
    storeId: normalizedStoreId,
    summary: report.summary,
    weather,
  };
};

export const createLossShrinkageCases = ({
  report,
  status = 'open',
  storeId,
}: {
  report: LossShrinkageReport;
  status?: LossShrinkageCaseStatus;
  storeId?: string;
}): LossShrinkageCase[] => {
  const normalizedStoreId = normalizeStoreId(storeId);

  return report.lines.map((line) => ({
    action: line.action,
    amount: line.amount,
    createdAt: report.generatedAt,
    evidence: line.evidence,
    id: `loss-case-${normalizedStoreId}-${sanitizeKeyPart(line.id)}`,
    lossType: line.lossType,
    metadata: {
      generatedAt: report.generatedAt,
      source: 'loss_shrinkage_report',
    },
    responsible: line.responsible,
    rootCause: line.rootCause,
    sourceId: line.id,
    status,
    storeId: normalizedStoreId,
    title: line.title,
    updatedAt: report.generatedAt,
  }));
};

export const createOwnerDecisionRecords = ({
  report,
  storeId,
}: {
  report: OwnerDecisionBookReport;
  storeId?: string;
}): OwnerDecisionRecord[] => {
  const normalizedStoreId = normalizeStoreId(storeId);

  return report.decisions.map((decision) => ({
    decisionType: decision.decisionType,
    decidedAt: decision.createdAt,
    entityId: decision.entityId,
    expectedImpact: decision.expectedImpact,
    financialImpact: decision.financialImpact,
    id: `owner-decision-${normalizedStoreId}-${sanitizeKeyPart(decision.id)}`,
    metadata: {
      generatedAt: report.generatedAt,
      sourceDecisionId: decision.id,
    },
    outcomeDetail: decision.outcomeDetail,
    outcomeStatus: decision.outcomeStatus,
    reason: decision.reason,
    responsible: decision.responsible,
    reviewedAt: getOwnerDecisionReviewDate(decision),
    storeId: normalizedStoreId,
    title: decision.title,
  }));
};

export const createOperationalSimulationRun = ({
  generatedAt = new Date().toISOString(),
  generatedBy,
  id,
  input = {},
  report,
  scenarioType = 'mixed',
  storeId,
  title = 'Simulador operativo',
}: {
  generatedAt?: string;
  generatedBy?: string;
  id?: string;
  input?: Record<string, unknown>;
  report: OperationalDecisionSimulationReport;
  scenarioType?: OperationalSimulationScenarioType;
  storeId?: string;
  title?: string;
}): OperationalSimulationRun => {
  const normalizedStoreId = normalizeStoreId(storeId);

  return {
    generatedAt,
    generatedBy,
    id: id ?? `operational-simulation-${normalizedStoreId}-${timestampKey(generatedAt)}`,
    input,
    result: report,
    risk: getSimulationRisk(report),
    scenarioType,
    storeId: normalizedStoreId,
    title,
  };
};

export const createBusinessHealthScoreSnapshot = ({
  businessDate,
  id,
  report,
  storeId,
}: {
  businessDate?: string;
  id?: string;
  report: BusinessHealthScoreReport;
  storeId?: string;
}): BusinessHealthScoreSnapshot => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const resolvedBusinessDate = businessDate ?? toDateKey(report.generatedAt);

  return {
    businessDate: resolvedBusinessDate,
    generatedAt: report.generatedAt,
    headline: report.headline,
    id: id ?? `business-health-${normalizedStoreId}-${resolvedBusinessDate}`,
    score: report.score,
    signals: report.signals,
    storeId: normalizedStoreId,
    summary: report.summary,
    tone: report.tone,
  };
};
