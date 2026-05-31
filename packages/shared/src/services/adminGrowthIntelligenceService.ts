import type { AdvancedPromotionReport } from '../utils/advancedPromotions';
import type {
  DemandForecastCalendarEvent,
  DemandForecastReport,
  DemandWeatherSignal,
} from '../utils/demandForecast';
import type { LossShrinkageReport } from '../utils/lossShrinkage';
import { normalizeStoreId } from '../utils/multiStore';
import type { OperationalDecisionSimulationReport } from '../utils/operationalDecisionSimulator';
import type { BusinessHealthScoreReport } from '../utils/businessHealthScore';
import type { OwnerDecisionBookReport } from '../utils/ownerDecisionBook';
import {
  createBusinessHealthScoreSnapshot,
  createDemandForecastSnapshot,
  createLossShrinkageCases,
  createOperationalSimulationRun,
  createOwnerDecisionRecords,
  createPromotionIntelligenceSnapshot,
  type BusinessHealthScoreSnapshot,
  type DemandForecastSnapshot,
  type LossShrinkageCase,
  type OperationalSimulationRun,
  type OwnerDecisionRecord,
  type PromotionIntelligenceSnapshot,
} from '../utils/growthIntelligenceSnapshots';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const PROMOTION_INTELLIGENCE_STORAGE_KEY = '@appmayda/promotion-intelligence-snapshots';
const DEMAND_FORECAST_STORAGE_KEY = '@appmayda/demand-forecast-snapshots';
const LOSS_SHRINKAGE_CASES_STORAGE_KEY = '@appmayda/loss-shrinkage-cases';
const OWNER_DECISION_RECORDS_STORAGE_KEY = '@appmayda/owner-decision-records';
const OPERATIONAL_SIMULATION_RUNS_STORAGE_KEY = '@appmayda/operational-simulation-runs';
const BUSINESS_HEALTH_SCORE_STORAGE_KEY = '@appmayda/business-health-score-snapshots';

type PromotionIntelligenceSnapshotRow = {
  blocks_promotion_changes: boolean;
  generated_at: string;
  id: string;
  signals: PromotionIntelligenceSnapshot['signals'];
  store_id?: string | null;
  summary: PromotionIntelligenceSnapshot['summary'];
};

type DemandForecastSnapshotRow = {
  calendar_events?: DemandForecastCalendarEvent[] | null;
  forecast_days: number;
  generated_at: string;
  id: string;
  lines: DemandForecastSnapshot['lines'];
  store_id?: string | null;
  summary: DemandForecastSnapshot['summary'];
  weather_signal?: DemandWeatherSignal | null;
};

type LossShrinkageCaseRow = {
  action: string;
  amount: number;
  created_at: string;
  evidence: string;
  id: string;
  loss_type: LossShrinkageCase['lossType'];
  metadata?: Record<string, unknown> | null;
  responsible: string;
  root_cause: string;
  source_id: string;
  status: LossShrinkageCase['status'];
  store_id?: string | null;
  title: string;
  updated_at: string;
};

type OwnerDecisionRecordRow = {
  decided_at: string;
  decision_type: OwnerDecisionRecord['decisionType'];
  entity_id: string;
  expected_impact: string;
  financial_impact: number;
  id: string;
  metadata?: Record<string, unknown> | null;
  outcome_detail: string;
  outcome_status: OwnerDecisionRecord['outcomeStatus'];
  reason: string;
  responsible: string;
  reviewed_at?: string | null;
  store_id?: string | null;
  title: string;
};

type OperationalSimulationRunRow = {
  generated_at: string;
  generated_by?: string | null;
  id: string;
  input: Record<string, unknown>;
  result: OperationalSimulationRun['result'];
  risk: OperationalSimulationRun['risk'];
  scenario_type: OperationalSimulationRun['scenarioType'];
  store_id?: string | null;
  title: string;
};

type BusinessHealthScoreSnapshotRow = {
  business_date: string;
  generated_at: string;
  headline: string;
  id: string;
  score: number;
  signals: BusinessHealthScoreSnapshot['signals'];
  store_id?: string | null;
  summary: BusinessHealthScoreSnapshot['summary'];
  tone: BusinessHealthScoreSnapshot['tone'];
};

export type AdminGrowthIntelligenceSnapshot = {
  businessHealthScoreSnapshots: BusinessHealthScoreSnapshot[];
  demandForecastSnapshots: DemandForecastSnapshot[];
  lossShrinkageCases: LossShrinkageCase[];
  operationalSimulationRuns: OperationalSimulationRun[];
  ownerDecisionRecords: OwnerDecisionRecord[];
  promotionIntelligenceSnapshots: PromotionIntelligenceSnapshot[];
};

const mergeById = <Item extends { id: string }>(items: Item[]) => {
  const map = new Map<string, Item>();

  items.forEach((item) => {
    map.set(item.id, item);
  });

  return [...map.values()];
};

const getSortDate = (item: {
  createdAt?: string;
  decidedAt?: string;
  generatedAt?: string;
  updatedAt?: string;
}) => Date.parse(item.updatedAt ?? item.generatedAt ?? item.decidedAt ?? item.createdAt ?? '') || 0;

const sortRecent = <Item extends {
  createdAt?: string;
  decidedAt?: string;
  generatedAt?: string;
  id: string;
  updatedAt?: string;
}>(items: Item[], limit: number) =>
  [...items]
    .sort((first, second) => getSortDate(second) - getSortDate(first) || first.id.localeCompare(second.id))
    .slice(0, limit);

const upsertLocal = async <Item extends {
  createdAt?: string;
  decidedAt?: string;
  generatedAt?: string;
  id: string;
  updatedAt?: string;
}>(storageKey: string, item: Item, limit: number) => {
  const current = await readJsonStorage<Item[]>(storageKey, []);
  const next = sortRecent(mergeById([item, ...current]), limit);

  await writeJsonStorage(storageKey, next);
  return item;
};

const fromPromotionSnapshotRow = (row: PromotionIntelligenceSnapshotRow): PromotionIntelligenceSnapshot => ({
  blocksPromotionChanges: row.blocks_promotion_changes,
  generatedAt: row.generated_at,
  id: row.id,
  signals: row.signals ?? [],
  storeId: normalizeStoreId(row.store_id),
  summary: row.summary,
});

const toPromotionSnapshotRow = (
  snapshot: PromotionIntelligenceSnapshot,
): PromotionIntelligenceSnapshotRow => ({
  blocks_promotion_changes: snapshot.blocksPromotionChanges,
  generated_at: snapshot.generatedAt,
  id: snapshot.id,
  signals: snapshot.signals,
  store_id: normalizeStoreId(snapshot.storeId),
  summary: snapshot.summary,
});

const fromDemandForecastSnapshotRow = (row: DemandForecastSnapshotRow): DemandForecastSnapshot => ({
  calendarEvents: row.calendar_events ?? [],
  forecastDays: row.forecast_days,
  generatedAt: row.generated_at,
  id: row.id,
  lines: row.lines ?? [],
  storeId: normalizeStoreId(row.store_id),
  summary: row.summary,
  weather: row.weather_signal ?? 'normal',
});

const toDemandForecastSnapshotRow = (snapshot: DemandForecastSnapshot): DemandForecastSnapshotRow => ({
  calendar_events: snapshot.calendarEvents,
  forecast_days: snapshot.forecastDays,
  generated_at: snapshot.generatedAt,
  id: snapshot.id,
  lines: snapshot.lines,
  store_id: normalizeStoreId(snapshot.storeId),
  summary: snapshot.summary,
  weather_signal: snapshot.weather,
});

const fromLossShrinkageCaseRow = (row: LossShrinkageCaseRow): LossShrinkageCase => ({
  action: row.action,
  amount: Number(row.amount),
  createdAt: row.created_at,
  evidence: row.evidence,
  id: row.id,
  lossType: row.loss_type,
  metadata: row.metadata ?? {},
  responsible: row.responsible,
  rootCause: row.root_cause,
  sourceId: row.source_id,
  status: row.status,
  storeId: normalizeStoreId(row.store_id),
  title: row.title,
  updatedAt: row.updated_at,
});

const toLossShrinkageCaseRow = (lossCase: LossShrinkageCase): LossShrinkageCaseRow => ({
  action: lossCase.action,
  amount: lossCase.amount,
  created_at: lossCase.createdAt,
  evidence: lossCase.evidence,
  id: lossCase.id,
  loss_type: lossCase.lossType,
  metadata: lossCase.metadata,
  responsible: lossCase.responsible,
  root_cause: lossCase.rootCause,
  source_id: lossCase.sourceId,
  status: lossCase.status,
  store_id: normalizeStoreId(lossCase.storeId),
  title: lossCase.title,
  updated_at: lossCase.updatedAt,
});

const fromOwnerDecisionRecordRow = (row: OwnerDecisionRecordRow): OwnerDecisionRecord => ({
  decidedAt: row.decided_at,
  decisionType: row.decision_type,
  entityId: row.entity_id,
  expectedImpact: row.expected_impact,
  financialImpact: Number(row.financial_impact),
  id: row.id,
  metadata: row.metadata ?? {},
  outcomeDetail: row.outcome_detail,
  outcomeStatus: row.outcome_status,
  reason: row.reason,
  responsible: row.responsible,
  reviewedAt: row.reviewed_at ?? undefined,
  storeId: normalizeStoreId(row.store_id),
  title: row.title,
});

const toOwnerDecisionRecordRow = (record: OwnerDecisionRecord): OwnerDecisionRecordRow => ({
  decided_at: record.decidedAt,
  decision_type: record.decisionType,
  entity_id: record.entityId,
  expected_impact: record.expectedImpact,
  financial_impact: record.financialImpact,
  id: record.id,
  metadata: record.metadata,
  outcome_detail: record.outcomeDetail,
  outcome_status: record.outcomeStatus,
  reason: record.reason,
  responsible: record.responsible,
  reviewed_at: record.reviewedAt ?? null,
  store_id: normalizeStoreId(record.storeId),
  title: record.title,
});

const fromOperationalSimulationRunRow = (row: OperationalSimulationRunRow): OperationalSimulationRun => ({
  generatedAt: row.generated_at,
  generatedBy: row.generated_by ?? undefined,
  id: row.id,
  input: row.input ?? {},
  result: row.result,
  risk: row.risk,
  scenarioType: row.scenario_type,
  storeId: normalizeStoreId(row.store_id),
  title: row.title,
});

const toOperationalSimulationRunRow = (run: OperationalSimulationRun): OperationalSimulationRunRow => ({
  generated_at: run.generatedAt,
  generated_by: run.generatedBy ?? null,
  id: run.id,
  input: run.input,
  result: run.result,
  risk: run.risk,
  scenario_type: run.scenarioType,
  store_id: normalizeStoreId(run.storeId),
  title: run.title,
});

const fromBusinessHealthScoreSnapshotRow = (row: BusinessHealthScoreSnapshotRow): BusinessHealthScoreSnapshot => ({
  businessDate: row.business_date,
  generatedAt: row.generated_at,
  headline: row.headline,
  id: row.id,
  score: Number(row.score),
  signals: row.signals ?? [],
  storeId: normalizeStoreId(row.store_id),
  summary: row.summary,
  tone: row.tone,
});

const toBusinessHealthScoreSnapshotRow = (
  snapshot: BusinessHealthScoreSnapshot,
): BusinessHealthScoreSnapshotRow => ({
  business_date: snapshot.businessDate,
  generated_at: snapshot.generatedAt,
  headline: snapshot.headline,
  id: snapshot.id,
  score: snapshot.score,
  signals: snapshot.signals,
  store_id: normalizeStoreId(snapshot.storeId),
  summary: snapshot.summary,
  tone: snapshot.tone,
});

const loadRemoteRows = async <Row>(path: string) => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    return await supabaseFetch<Row[]>(path);
  } catch {
    return null;
  }
};

export const loadPromotionIntelligenceSnapshots = async (limit = 80) => {
  const remoteRows = await loadRemoteRows<PromotionIntelligenceSnapshotRow>(
    `promotion_intelligence_snapshots?select=*&order=generated_at.desc&limit=${limit}`,
  );

  if (remoteRows) {
    const snapshots = remoteRows.map(fromPromotionSnapshotRow);
    await writeJsonStorage(PROMOTION_INTELLIGENCE_STORAGE_KEY, snapshots).catch(() => undefined);
    return snapshots;
  }

  return sortRecent(await readJsonStorage<PromotionIntelligenceSnapshot[]>(PROMOTION_INTELLIGENCE_STORAGE_KEY, []), limit);
};

export const savePromotionIntelligenceSnapshot = async (snapshot: PromotionIntelligenceSnapshot) => {
  const normalizedSnapshot = {
    ...snapshot,
    storeId: normalizeStoreId(snapshot.storeId),
  };

  await upsertLocal(PROMOTION_INTELLIGENCE_STORAGE_KEY, normalizedSnapshot, 80);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_promotion_intelligence_snapshot', {
      method: 'POST',
      body: {
        snapshot_input: toPromotionSnapshotRow(normalizedSnapshot),
      },
    }).catch(() => undefined);
  }

  return normalizedSnapshot;
};

export const createAndSavePromotionIntelligenceSnapshot = async ({
  report,
  storeId,
}: {
  report: AdvancedPromotionReport;
  storeId?: string;
}) => savePromotionIntelligenceSnapshot(createPromotionIntelligenceSnapshot({ report, storeId }));

export const loadDemandForecastSnapshots = async (limit = 80) => {
  const remoteRows = await loadRemoteRows<DemandForecastSnapshotRow>(
    `demand_forecast_snapshots?select=*&order=generated_at.desc&limit=${limit}`,
  );

  if (remoteRows) {
    const snapshots = remoteRows.map(fromDemandForecastSnapshotRow);
    await writeJsonStorage(DEMAND_FORECAST_STORAGE_KEY, snapshots).catch(() => undefined);
    return snapshots;
  }

  return sortRecent(await readJsonStorage<DemandForecastSnapshot[]>(DEMAND_FORECAST_STORAGE_KEY, []), limit);
};

export const saveDemandForecastSnapshot = async (snapshot: DemandForecastSnapshot) => {
  const normalizedSnapshot = {
    ...snapshot,
    storeId: normalizeStoreId(snapshot.storeId),
  };

  await upsertLocal(DEMAND_FORECAST_STORAGE_KEY, normalizedSnapshot, 80);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_demand_forecast_snapshot', {
      method: 'POST',
      body: {
        snapshot_input: toDemandForecastSnapshotRow(normalizedSnapshot),
      },
    }).catch(() => undefined);
  }

  return normalizedSnapshot;
};

export const createAndSaveDemandForecastSnapshot = async ({
  calendarEvents,
  report,
  storeId,
  weather,
}: {
  calendarEvents?: DemandForecastCalendarEvent[];
  report: DemandForecastReport;
  storeId?: string;
  weather?: DemandWeatherSignal;
}) => saveDemandForecastSnapshot(createDemandForecastSnapshot({
  calendarEvents,
  report,
  storeId,
  weather,
}));

export const loadLossShrinkageCases = async (limit = 200) => {
  const remoteRows = await loadRemoteRows<LossShrinkageCaseRow>(
    `loss_shrinkage_cases?select=*&order=updated_at.desc&limit=${limit}`,
  );

  if (remoteRows) {
    const cases = remoteRows.map(fromLossShrinkageCaseRow);
    await writeJsonStorage(LOSS_SHRINKAGE_CASES_STORAGE_KEY, cases).catch(() => undefined);
    return cases;
  }

  return sortRecent(await readJsonStorage<LossShrinkageCase[]>(LOSS_SHRINKAGE_CASES_STORAGE_KEY, []), limit);
};

export const saveLossShrinkageCase = async (lossCase: LossShrinkageCase) => {
  const normalizedCase = {
    ...lossCase,
    storeId: normalizeStoreId(lossCase.storeId),
  };

  await upsertLocal(LOSS_SHRINKAGE_CASES_STORAGE_KEY, normalizedCase, 200);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/upsert_loss_shrinkage_case', {
      method: 'POST',
      body: {
        case_input: toLossShrinkageCaseRow(normalizedCase),
      },
    }).catch(() => undefined);
  }

  return normalizedCase;
};

export const createAndSaveLossShrinkageCases = async ({
  report,
  storeId,
}: {
  report: LossShrinkageReport;
  storeId?: string;
}) => Promise.all(createLossShrinkageCases({ report, storeId }).map(saveLossShrinkageCase));

export const loadOwnerDecisionRecords = async (limit = 200) => {
  const remoteRows = await loadRemoteRows<OwnerDecisionRecordRow>(
    `owner_decision_records?select=*&order=decided_at.desc&limit=${limit}`,
  );

  if (remoteRows) {
    const records = remoteRows.map(fromOwnerDecisionRecordRow);
    await writeJsonStorage(OWNER_DECISION_RECORDS_STORAGE_KEY, records).catch(() => undefined);
    return records;
  }

  return sortRecent(await readJsonStorage<OwnerDecisionRecord[]>(OWNER_DECISION_RECORDS_STORAGE_KEY, []), limit);
};

export const saveOwnerDecisionRecord = async (record: OwnerDecisionRecord) => {
  const normalizedRecord = {
    ...record,
    storeId: normalizeStoreId(record.storeId),
  };

  await upsertLocal(OWNER_DECISION_RECORDS_STORAGE_KEY, normalizedRecord, 200);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/record_owner_decision_record', {
      method: 'POST',
      body: {
        decision_input: toOwnerDecisionRecordRow(normalizedRecord),
      },
    }).catch(() => undefined);
  }

  return normalizedRecord;
};

export const createAndSaveOwnerDecisionRecords = async ({
  report,
  storeId,
}: {
  report: OwnerDecisionBookReport;
  storeId?: string;
}) => Promise.all(createOwnerDecisionRecords({ report, storeId }).map(saveOwnerDecisionRecord));

export const loadOperationalSimulationRuns = async (limit = 120) => {
  const remoteRows = await loadRemoteRows<OperationalSimulationRunRow>(
    `operational_simulation_runs?select=*&order=generated_at.desc&limit=${limit}`,
  );

  if (remoteRows) {
    const runs = remoteRows.map(fromOperationalSimulationRunRow);
    await writeJsonStorage(OPERATIONAL_SIMULATION_RUNS_STORAGE_KEY, runs).catch(() => undefined);
    return runs;
  }

  return sortRecent(await readJsonStorage<OperationalSimulationRun[]>(OPERATIONAL_SIMULATION_RUNS_STORAGE_KEY, []), limit);
};

export const saveOperationalSimulationRun = async (run: OperationalSimulationRun) => {
  const normalizedRun = {
    ...run,
    storeId: normalizeStoreId(run.storeId),
  };

  await upsertLocal(OPERATIONAL_SIMULATION_RUNS_STORAGE_KEY, normalizedRun, 120);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_operational_simulation_run', {
      method: 'POST',
      body: {
        run_input: toOperationalSimulationRunRow(normalizedRun),
      },
    }).catch(() => undefined);
  }

  return normalizedRun;
};

export const createAndSaveOperationalSimulationRun = async ({
  generatedBy,
  input,
  report,
  storeId,
  title,
}: {
  generatedBy?: string;
  input?: Record<string, unknown>;
  report: OperationalDecisionSimulationReport;
  storeId?: string;
  title?: string;
}) => saveOperationalSimulationRun(createOperationalSimulationRun({
  generatedBy,
  input,
  report,
  storeId,
  title,
}));

export const loadBusinessHealthScoreSnapshots = async (limit = 120) => {
  const remoteRows = await loadRemoteRows<BusinessHealthScoreSnapshotRow>(
    `business_health_score_snapshots?select=*&order=business_date.desc,generated_at.desc&limit=${limit}`,
  );

  if (remoteRows) {
    const snapshots = remoteRows.map(fromBusinessHealthScoreSnapshotRow);
    await writeJsonStorage(BUSINESS_HEALTH_SCORE_STORAGE_KEY, snapshots).catch(() => undefined);
    return snapshots;
  }

  return sortRecent(await readJsonStorage<BusinessHealthScoreSnapshot[]>(BUSINESS_HEALTH_SCORE_STORAGE_KEY, []), limit);
};

export const saveBusinessHealthScoreSnapshot = async (snapshot: BusinessHealthScoreSnapshot) => {
  const normalizedSnapshot = {
    ...snapshot,
    storeId: normalizeStoreId(snapshot.storeId),
  };

  await upsertLocal(BUSINESS_HEALTH_SCORE_STORAGE_KEY, normalizedSnapshot, 120);

  if (isSupabaseConfigured()) {
    await supabaseFetch('rpc/save_business_health_score_snapshot', {
      method: 'POST',
      body: {
        snapshot_input: toBusinessHealthScoreSnapshotRow(normalizedSnapshot),
      },
    }).catch(() => undefined);
  }

  return normalizedSnapshot;
};

export const createAndSaveBusinessHealthScoreSnapshot = async ({
  businessDate,
  report,
  storeId,
}: {
  businessDate?: string;
  report: BusinessHealthScoreReport;
  storeId?: string;
}) => saveBusinessHealthScoreSnapshot(createBusinessHealthScoreSnapshot({
  businessDate,
  report,
  storeId,
}));

export const loadAdminGrowthIntelligenceSnapshot = async (): Promise<AdminGrowthIntelligenceSnapshot> => {
  const [
    promotionIntelligenceSnapshots,
    demandForecastSnapshots,
    lossShrinkageCases,
    ownerDecisionRecords,
    operationalSimulationRuns,
    businessHealthScoreSnapshots,
  ] = await Promise.all([
    loadPromotionIntelligenceSnapshots(),
    loadDemandForecastSnapshots(),
    loadLossShrinkageCases(),
    loadOwnerDecisionRecords(),
    loadOperationalSimulationRuns(),
    loadBusinessHealthScoreSnapshots(),
  ]);

  return {
    businessHealthScoreSnapshots,
    demandForecastSnapshots,
    lossShrinkageCases,
    operationalSimulationRuns,
    ownerDecisionRecords,
    promotionIntelligenceSnapshots,
  };
};
