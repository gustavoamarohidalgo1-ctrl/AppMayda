import type { AdminRole } from '../services/adminAuthService';
import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { Product } from '../types/shop';
import type { AppErrorEvent } from './errorMonitoring';
import { normalizeStoreId } from './multiStore';
import type { OutboxEntry } from './outbox';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import {
  DEFAULT_PRIVACY_RETENTION_POLICY,
  type PrivacyRetentionPolicy,
} from './privacyRetention';
import type { AdminRemoteConfig } from './remoteAdminConfig';

export type GovernanceTone = 'green' | 'red' | 'yellow';
export type GovernanceSeverity = 'critical' | 'high' | 'low' | 'medium';

export type ConfigGovernanceArea =
  | 'business_hours'
  | 'cash'
  | 'feature_flags'
  | 'permissions'
  | 'pricing'
  | 'sla'
  | 'stock';
export type ConfigChangeStatus = 'approved' | 'pending_owner' | 'rejected' | 'rolled_back';

export type ConfigChangeRecord = {
  approvedAt?: string;
  approvedBy?: string;
  area: ConfigGovernanceArea;
  createdAt: string;
  id: string;
  key: string;
  nextValue: unknown;
  previousValue: unknown;
  reason: string;
  requestedBy: string;
  rollbackOfId?: string;
  status: ConfigChangeStatus;
  storeId?: string;
};

export type ConfigGovernanceReport = {
  changes: ConfigChangeRecord[];
  generatedAt: string;
  summary: {
    approvedCount: number;
    highRiskPendingCount: number;
    pendingCount: number;
    rollbackAvailableCount: number;
    totalChanges: number;
  };
  tone: GovernanceTone;
};

export type ProposedChangeType =
  | 'cash'
  | 'permission'
  | 'price'
  | 'promotion'
  | 'remote_config'
  | 'stock'
  | 'supplier';

export type ProposedChange = {
  after: unknown;
  before: unknown;
  id: string;
  marginRateAfter?: number;
  marginRateBefore?: number;
  requestedByRole?: AdminRole;
  requiresApproval?: boolean;
  title: string;
  type: ProposedChangeType;
  valueImpactAmount?: number;
};

export type ChangeRiskLine = {
  blockers: string[];
  detail: string;
  evidenceRequired: string[];
  id: string;
  risk: GovernanceTone;
  score: number;
  title: string;
  type: ProposedChangeType;
};

export type ChangeRiskReport = {
  generatedAt: string;
  lines: ChangeRiskLine[];
  summary: {
    blockedChangeCount: number;
    highRiskCount: number;
    mediumRiskCount: number;
    totalChanges: number;
  };
};

export type OperationalDebtDomain =
  | 'catalog'
  | 'cash'
  | 'claims'
  | 'reports'
  | 'stock'
  | 'sync';

export type OperationalDebtLine = {
  actionLabel: string;
  ageDays: number;
  count: number;
  detail: string;
  domain: OperationalDebtDomain;
  id: string;
  score: number;
  severity: GovernanceSeverity;
  title: string;
};

export type OperationalDebtReport = {
  generatedAt: string;
  lines: OperationalDebtLine[];
  summary: {
    criticalCount: number;
    estimatedLostTimeHours: number;
    totalDebtItems: number;
    totalScore: number;
  };
  tone: GovernanceTone;
};

export type MajorIncidentKind =
  | 'app_outage'
  | 'cash_gap'
  | 'fake_payment'
  | 'major_delivery'
  | 'stock_loss';
export type MajorIncidentStatus = 'closed' | 'open' | 'preventing' | 'review';

export type MajorIncidentRecord = {
  actionTaken: string;
  correctiveAction: string;
  createdAt: string;
  financialImpact: number;
  id: string;
  kind: MajorIncidentKind;
  prevention: string;
  rootCause: string;
  severity: GovernanceSeverity;
  status: MajorIncidentStatus;
  title: string;
};

export type MajorIncidentBookReport = {
  generatedAt: string;
  incidents: MajorIncidentRecord[];
  summary: {
    financialImpact: number;
    openCount: number;
    preventionPendingCount: number;
    totalIncidents: number;
  };
  tone: GovernanceTone;
};

export type EvidenceActionType =
  | 'cash_difference'
  | 'payment_review'
  | 'price_change'
  | 'refund'
  | 'role_change'
  | 'stock_adjustment';
export type EvidenceRequirementStatus = 'missing' | 'present' | 'suggested';

export type EvidenceRequirementLine = {
  actionType: EvidenceActionType;
  detail: string;
  entityId: string;
  evidenceType: 'approval' | 'photo' | 'reason' | 'receipt' | 'screenshot' | 'signature';
  id: string;
  required: boolean;
  status: EvidenceRequirementStatus;
  title: string;
};

export type EvidenceEngineReport = {
  generatedAt: string;
  requirements: EvidenceRequirementLine[];
  summary: {
    missingRequiredCount: number;
    presentCount: number;
    requiredCount: number;
    suggestedCount: number;
  };
  tone: GovernanceTone;
};

export type ReleaseQualitySnapshot = {
  appVersion: string;
  bundleSizeKb: number;
  createdAt: string;
  criticalChangeCount: number;
  e2ePassed: number;
  errorCount: number;
  migrationVersion: string;
  performanceScore: number;
  permissionChangeCount: number;
};

export type ReleaseQualityControlReport = {
  generatedAt: string;
  regressions: Array<{
    detail: string;
    id: string;
    severity: GovernanceSeverity;
    title: string;
  }>;
  summary: {
    currentVersion: string;
    previousVersion?: string;
    regressionCount: number;
    releaseRisk: GovernanceTone;
  };
};

export type CriticalDependencyKey =
  | 'async_storage'
  | 'eas'
  | 'expo'
  | 'play_store'
  | 'secure_store'
  | 'supabase'
  | 'supabase_storage'
  | 'whatsapp';
export type CriticalDependencyStatus = 'degraded' | 'down' | 'ok' | 'unknown';

export type CriticalDependencySignal = {
  checkedAt: string;
  detail: string;
  key: CriticalDependencyKey;
  latencyMs?: number;
  status: CriticalDependencyStatus;
};

export type CriticalDependencyCenterReport = {
  dependencies: CriticalDependencySignal[];
  generatedAt: string;
  summary: {
    degradedCount: number;
    downCount: number;
    okCount: number;
    unknownCount: number;
  };
  tone: GovernanceTone;
};

export type EvidenceRetentionLine = {
  action: 'delete' | 'keep' | 'redact' | 'review';
  category: keyof PrivacyRetentionPolicy;
  detail: string;
  id: string;
  retentionDays: number;
  risk: GovernanceTone;
};

export type EvidenceRetentionReport = {
  generatedAt: string;
  lines: EvidenceRetentionLine[];
  policy: PrivacyRetentionPolicy;
  summary: {
    deleteCount: number;
    keepCount: number;
    redactCount: number;
    reviewCount: number;
  };
};

export type AdminGovernanceSnapshotKind =
  | 'change_risk'
  | 'config_governance'
  | 'critical_dependencies'
  | 'evidence_engine'
  | 'evidence_retention'
  | 'major_incident_book'
  | 'operational_debt'
  | 'release_quality';

export type AdminGovernanceSnapshot = {
  generatedAt: string;
  id: string;
  items: unknown[];
  kind: AdminGovernanceSnapshotKind;
  metadata: Record<string, unknown>;
  storeId: string;
  summary: Record<string, unknown>;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getAgeDays = (value: string | undefined, now: Date) => {
  const timestamp = parseTime(value);

  return timestamp > 0 ? Math.max(0, Math.floor((now.getTime() - timestamp) / DAY_MS)) : 0;
};

const getSeverity = (score: number): GovernanceSeverity => {
  if (score >= 90) {
    return 'critical';
  }

  if (score >= 65) {
    return 'high';
  }

  if (score >= 35) {
    return 'medium';
  }

  return 'low';
};

const getConfigChangeRisk = (change: ConfigChangeRecord): GovernanceTone => {
  if (change.status === 'rejected' || change.status === 'rolled_back') {
    return 'yellow';
  }

  if (change.area === 'permissions' || change.area === 'pricing' || change.area === 'cash') {
    return 'red';
  }

  if (change.area === 'feature_flags' || change.area === 'stock' || change.area === 'sla') {
    return 'yellow';
  }

  return 'green';
};

export const buildConfigGovernanceReport = ({
  changes,
  currentConfig,
  now = new Date(),
  storeId,
}: {
  changes: ConfigChangeRecord[];
  currentConfig?: AdminRemoteConfig;
  now?: Date;
  storeId?: string;
}): ConfigGovernanceReport => {
  const normalizedStoreId = normalizeStoreId(storeId ?? currentConfig?.storeId);
  const scopedChanges = changes
    .filter((change) => normalizeStoreId(change.storeId) === normalizedStoreId)
    .sort((first, second) => parseTime(second.createdAt) - parseTime(first.createdAt) || first.id.localeCompare(second.id));
  const pendingChanges = scopedChanges.filter((change) => change.status === 'pending_owner');
  const highRiskPendingCount = pendingChanges.filter((change) => getConfigChangeRisk(change) === 'red').length;
  const rollbackAvailableCount = scopedChanges.filter((change) => change.status === 'approved' && !change.rollbackOfId).length;

  return {
    changes: scopedChanges,
    generatedAt: now.toISOString(),
    summary: {
      approvedCount: scopedChanges.filter((change) => change.status === 'approved').length,
      highRiskPendingCount,
      pendingCount: pendingChanges.length,
      rollbackAvailableCount,
      totalChanges: scopedChanges.length,
    },
    tone: highRiskPendingCount > 0 ? 'red' : pendingChanges.length > 0 ? 'yellow' : 'green',
  };
};

const getValueChangeMagnitude = (before: unknown, after: unknown) => {
  const beforeNumber = Number(before);
  const afterNumber = Number(after);

  if (!Number.isFinite(beforeNumber) || !Number.isFinite(afterNumber) || beforeNumber === 0) {
    return before === after ? 0 : 0.25;
  }

  return Math.abs(afterNumber - beforeNumber) / Math.abs(beforeNumber);
};

const getEvidenceForChange = (change: ProposedChange): string[] => {
  const baseEvidence: string[] = [];

  if (change.type === 'price' || change.type === 'promotion') {
    baseEvidence.push('margen_calculado', 'motivo_comercial');
  }

  if (change.type === 'permission') {
    baseEvidence.push('aprobacion_dueno', 'simulacion_rol');
  }

  if (change.type === 'stock') {
    baseEvidence.push('foto_conteo', 'motivo_ajuste');
  }

  if (change.type === 'cash') {
    baseEvidence.push('motivo_caja', 'aprobacion');
  }

  if (change.type === 'supplier') {
    baseEvidence.push('cotizacion', 'comparativo_proveedor');
  }

  if (change.type === 'remote_config') {
    baseEvidence.push('diff_configuracion', 'plan_rollback');
  }

  return baseEvidence;
};

export const buildChangeRiskReport = ({
  changes,
  now = new Date(),
}: {
  changes: ProposedChange[];
  now?: Date;
}): ChangeRiskReport => {
  const lines = changes.map<ChangeRiskLine>((change) => {
    const blockers: string[] = [];
    let score = 20;

    score += Math.round(getValueChangeMagnitude(change.before, change.after) * 100);
    score += Math.min(30, Math.max(0, change.valueImpactAmount ?? 0) / 10);

    if (change.requiresApproval) {
      score += 20;
      blockers.push('requiere aprobacion del dueno');
    }

    if (change.type === 'permission' && change.requestedByRole !== 'owner') {
      score += 25;
      blockers.push('cambio de permisos no iniciado por owner');
    }

    if ((change.marginRateAfter ?? 1) < Math.min(0.2, change.marginRateBefore ?? 0.2)) {
      score += 35;
      blockers.push('margen posterior bajo minimo seguro');
    }

    const normalizedScore = Math.min(100, Math.round(score));
    const risk: GovernanceTone = normalizedScore >= 70 ? 'red' : normalizedScore >= 40 ? 'yellow' : 'green';

    return {
      blockers,
      detail: `${change.title}: impacto estimado S/ ${(change.valueImpactAmount ?? 0).toFixed(2)}.`,
      evidenceRequired: getEvidenceForChange(change),
      id: change.id,
      risk,
      score: normalizedScore,
      title: change.title,
      type: change.type,
    };
  }).sort((first, second) => second.score - first.score || first.title.localeCompare(second.title));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      blockedChangeCount: lines.filter((line) => line.blockers.length > 0).length,
      highRiskCount: lines.filter((line) => line.risk === 'red').length,
      mediumRiskCount: lines.filter((line) => line.risk === 'yellow').length,
      totalChanges: lines.length,
    },
  };
};

export const buildOperationalDebtReport = ({
  cashClosures = [],
  claims = [],
  lastReportSnapshotAt,
  now = new Date(),
  orders = [],
  outboxEntries = [],
  products = [],
  stockMovements = [],
}: {
  cashClosures?: CashClosure[];
  claims?: Array<{ createdAt: string; status: string }>;
  lastReportSnapshotAt?: string;
  now?: Date;
  orders?: AdminOrder[];
  outboxEntries?: OutboxEntry[];
  products?: Product[];
  stockMovements?: StockMovement[];
}): OperationalDebtReport => {
  const lines: OperationalDebtLine[] = [];
  const productsWithoutCost = products.filter((product) => product.active && (product.cost === undefined || product.cost <= 0));
  const deliveredWithoutClosure = orders.filter((order) =>
    order.status === 'delivered' &&
    !cashClosures.some((closure) => closure.snapshot?.orders.some((snapshotOrder) => snapshotOrder.id === order.id)),
  );
  const oldClaims = claims.filter((claim) =>
    (claim.status === 'open' || claim.status === 'in_review') && getAgeDays(claim.createdAt, now) >= 2,
  );
  const syncDebt = outboxEntries.filter((entry) => entry.status === 'failed' || entry.status === 'conflict' || entry.status === 'queued');
  const productsWithoutRecentCount = products.filter((product) => {
    const latestMovement = stockMovements
      .filter((movement) => movement.productId === product.id)
      .sort((first, second) => parseTime(second.createdAt) - parseTime(first.createdAt))[0];

    return product.active && getAgeDays(latestMovement?.createdAt, now) >= 30;
  });
  const snapshotAgeDays = lastReportSnapshotAt ? getAgeDays(lastReportSnapshotAt, now) : 999;

  const addLine = (line: Omit<OperationalDebtLine, 'severity'>) => {
    lines.push({
      ...line,
      severity: getSeverity(line.score),
    });
  };

  if (productsWithoutCost.length > 0) {
    addLine({
      actionLabel: 'Completar costos',
      ageDays: 0,
      count: productsWithoutCost.length,
      detail: `${productsWithoutCost.length} producto(s) activos sin costo confiable.`,
      domain: 'catalog',
      id: 'debt-products-without-cost',
      score: Math.min(100, 25 + productsWithoutCost.length * 8),
      title: 'Catalogo sin costo',
    });
  }

  if (deliveredWithoutClosure.length > 0) {
    addLine({
      actionLabel: 'Vincular cierre',
      ageDays: Math.max(0, ...deliveredWithoutClosure.map((order) => getAgeDays(order.createdAt, now))),
      count: deliveredWithoutClosure.length,
      detail: `${deliveredWithoutClosure.length} pedido(s) entregados sin cierre visible.`,
      domain: 'cash',
      id: 'debt-orders-without-cash-close',
      score: Math.min(100, 35 + deliveredWithoutClosure.length * 12),
      title: 'Pedidos sin cierre',
    });
  }

  if (oldClaims.length > 0) {
    addLine({
      actionLabel: 'Resolver reclamos',
      ageDays: Math.max(...oldClaims.map((claim) => getAgeDays(claim.createdAt, now))),
      count: oldClaims.length,
      detail: `${oldClaims.length} reclamo(s) antiguos abiertos.`,
      domain: 'claims',
      id: 'debt-old-claims',
      score: Math.min(100, 40 + oldClaims.length * 10),
      title: 'Reclamos envejecidos',
    });
  }

  if (syncDebt.length > 0) {
    addLine({
      actionLabel: 'Limpiar cola',
      ageDays: Math.max(0, ...syncDebt.map((entry) => getAgeDays(entry.createdAt, now))),
      count: syncDebt.length,
      detail: `${syncDebt.length} accion(es) pendientes o fallidas.`,
      domain: 'sync',
      id: 'debt-sync',
      score: Math.min(100, 30 + syncDebt.length * 9),
      title: 'Deuda de sincronizacion',
    });
  }

  if (productsWithoutRecentCount.length > 0) {
    addLine({
      actionLabel: 'Contar stock',
      ageDays: 30,
      count: productsWithoutRecentCount.length,
      detail: `${productsWithoutRecentCount.length} producto(s) sin conteo/movimiento reciente.`,
      domain: 'stock',
      id: 'debt-stock-count',
      score: Math.min(100, 25 + productsWithoutRecentCount.length * 5),
      title: 'Stock sin conteo reciente',
    });
  }

  if (snapshotAgeDays >= 2) {
    addLine({
      actionLabel: 'Generar snapshot',
      ageDays: snapshotAgeDays,
      count: 1,
      detail: lastReportSnapshotAt ? `Ultimo snapshot hace ${snapshotAgeDays} dia(s).` : 'No hay snapshot de reportes registrado.',
      domain: 'reports',
      id: 'debt-report-snapshot',
      score: snapshotAgeDays >= 7 ? 80 : 45,
      title: 'Reporte sin snapshot reciente',
    });
  }

  const sortedLines = lines.sort((first, second) => second.score - first.score || first.title.localeCompare(second.title));
  const criticalCount = sortedLines.filter((line) => line.severity === 'critical' || line.severity === 'high').length;

  return {
    generatedAt: now.toISOString(),
    lines: sortedLines,
    summary: {
      criticalCount,
      estimatedLostTimeHours: Math.round(sortedLines.reduce((total, line) => total + line.count * 0.25, 0) * 10) / 10,
      totalDebtItems: sortedLines.reduce((total, line) => total + line.count, 0),
      totalScore: sortedLines.reduce((total, line) => total + line.score, 0),
    },
    tone: criticalCount > 0 ? 'red' : sortedLines.length > 0 ? 'yellow' : 'green',
  };
};

export const buildMajorIncidentBookReport = ({
  appErrorEvents = [],
  cashClosures = [],
  incidents = [],
  now = new Date(),
  paymentReconciliationReport,
  stockLossAmount = 0,
}: {
  appErrorEvents?: AppErrorEvent[];
  cashClosures?: CashClosure[];
  incidents?: MajorIncidentRecord[];
  now?: Date;
  paymentReconciliationReport?: PaymentReconciliationReport;
  stockLossAmount?: number;
}): MajorIncidentBookReport => {
  const generatedIncidents: MajorIncidentRecord[] = [];
  const fatalErrors = appErrorEvents.filter((event) => event.severity === 'fatal');
  const majorCashGap = cashClosures.find((closure) => Math.abs(closure.difference) >= 100);
  const fakePaymentCount = paymentReconciliationReport?.issues.filter((issue) => issue.severity === 'high').length ?? 0;

  if (fatalErrors.length > 0) {
    generatedIncidents.push({
      actionTaken: 'Abrir debug bundle y revisar release actual.',
      correctiveAction: 'Corregir crash y agregar prueba de regresion.',
      createdAt: fatalErrors[0]?.createdAt ?? now.toISOString(),
      financialImpact: 0,
      id: 'incident-app-outage',
      kind: 'app_outage',
      prevention: 'Monitoreo sintetico y release gate con crash-free.',
      rootCause: fatalErrors[0]?.message ?? 'Crash fatal de app.',
      severity: 'critical',
      status: 'open',
      title: 'Caida o error fatal de app',
    });
  }

  if (majorCashGap) {
    generatedIncidents.push({
      actionTaken: 'Congelar cierre y auditar pagos del dia.',
      correctiveAction: 'Recontar caja y registrar evidencia.',
      createdAt: majorCashGap.closedAt,
      financialImpact: Math.abs(majorCashGap.difference),
      id: `incident-cash-${majorCashGap.id}`,
      kind: 'cash_gap',
      prevention: 'Exigir motivo, aprobacion y evidencia para diferencias grandes.',
      rootCause: majorCashGap.differenceReason ?? 'Diferencia de caja sin causa registrada.',
      severity: 'critical',
      status: 'review',
      title: 'Caja descuadrada grave',
    });
  }

  if (fakePaymentCount > 0) {
    generatedIncidents.push({
      actionTaken: 'Bloquear entregas con pago observado.',
      correctiveAction: 'Conciliar operacion, monto, hora y comprobante.',
      createdAt: now.toISOString(),
      financialImpact: paymentReconciliationReport?.pendingDigitalAmount ?? 0,
      id: 'incident-fake-payment-risk',
      kind: 'fake_payment',
      prevention: 'OCR/conciliacion y doble aprobacion para pagos dudosos.',
      rootCause: `${fakePaymentCount} pago(s) de alto riesgo.`,
      severity: 'high',
      status: 'open',
      title: 'Riesgo de pago falso',
    });
  }

  if (stockLossAmount >= 100) {
    generatedIncidents.push({
      actionTaken: 'Recontar inventario critico.',
      correctiveAction: 'Ajustar stock con evidencia y responsable.',
      createdAt: now.toISOString(),
      financialImpact: stockLossAmount,
      id: 'incident-stock-loss',
      kind: 'stock_loss',
      prevention: 'Conteos ciclicos y aprobacion para ajustes grandes.',
      rootCause: 'Perdida de stock supera umbral mayor.',
      severity: 'high',
      status: 'review',
      title: 'Perdida importante de stock',
    });
  }

  const allIncidents = [...generatedIncidents, ...incidents]
    .sort((first, second) => parseTime(second.createdAt) - parseTime(first.createdAt) || first.title.localeCompare(second.title));
  const openCount = allIncidents.filter((incident) => incident.status === 'open' || incident.status === 'review').length;
  const preventionPendingCount = allIncidents.filter((incident) => incident.status !== 'preventing' && incident.status !== 'closed').length;

  return {
    generatedAt: now.toISOString(),
    incidents: allIncidents,
    summary: {
      financialImpact: allIncidents.reduce((total, incident) => total + incident.financialImpact, 0),
      openCount,
      preventionPendingCount,
      totalIncidents: allIncidents.length,
    },
    tone: allIncidents.some((incident) => incident.severity === 'critical') ? 'red' : openCount > 0 ? 'yellow' : 'green',
  };
};

const addEvidence = (
  requirements: EvidenceRequirementLine[],
  requirement: Omit<EvidenceRequirementLine, 'id'>,
) => {
  requirements.push({
    ...requirement,
    id: `evidence-${requirement.actionType}-${requirement.entityId}-${requirement.evidenceType}-${requirements.length + 1}`,
  });
};

export const buildEvidenceEngineReport = ({
  cashClosures = [],
  now = new Date(),
  orders = [],
  proposedChanges = [],
  stockMovements = [],
}: {
  cashClosures?: CashClosure[];
  now?: Date;
  orders?: AdminOrder[];
  proposedChanges?: ProposedChange[];
  stockMovements?: StockMovement[];
}): EvidenceEngineReport => {
  const requirements: EvidenceRequirementLine[] = [];

  orders
    .filter((order) => (order.paymentMethod === 'Yape' || order.paymentMethod === 'Plin') && order.paymentStatus !== 'verified')
    .forEach((order) => {
      addEvidence(requirements, {
        actionType: 'payment_review',
        detail: `${order.id} requiere operacion o comprobante antes de liberar.`,
        entityId: order.id,
        evidenceType: 'receipt',
        required: true,
        status: order.paymentOperationNumber || order.paymentProofImageUrl ? 'present' : 'missing',
        title: 'Evidencia de pago digital',
      });
    });

  cashClosures
    .filter((closure) => Math.abs(closure.difference) >= 20)
    .forEach((closure) => {
      addEvidence(requirements, {
        actionType: 'cash_difference',
        detail: `${closure.businessDate}: diferencia S/ ${closure.difference.toFixed(2)}.`,
        entityId: closure.id,
        evidenceType: 'reason',
        required: true,
        status: closure.differenceReason?.trim() ? 'present' : 'missing',
        title: 'Motivo de diferencia de caja',
      });
    });

  stockMovements
    .filter((movement) => Math.abs(movement.quantity) >= 10 || movement.nextStock < 0)
    .forEach((movement) => {
      addEvidence(requirements, {
        actionType: 'stock_adjustment',
        detail: `${movement.productName}: ajuste ${movement.quantity}.`,
        entityId: movement.id,
        evidenceType: 'photo',
        required: true,
        status: /foto|evidencia|conteo/i.test(movement.reason) ? 'present' : 'missing',
        title: 'Foto o evidencia de conteo',
      });
    });

  proposedChanges.forEach((change) => {
    if (change.type === 'price') {
      addEvidence(requirements, {
        actionType: 'price_change',
        detail: `${change.title}: requiere motivo comercial y margen.`,
        entityId: change.id,
        evidenceType: 'approval',
        required: Boolean(change.requiresApproval),
        status: change.requiresApproval ? 'missing' : 'suggested',
        title: 'Aprobacion de cambio de precio',
      });
    }

    if (change.type === 'permission') {
      addEvidence(requirements, {
        actionType: 'role_change',
        detail: `${change.title}: simular rol y aprobar.`,
        entityId: change.id,
        evidenceType: 'signature',
        required: true,
        status: 'missing',
        title: 'Firma/aprobacion de permiso',
      });
    }
  });

  const missingRequiredCount = requirements.filter((line) => line.required && line.status === 'missing').length;

  return {
    generatedAt: now.toISOString(),
    requirements,
    summary: {
      missingRequiredCount,
      presentCount: requirements.filter((line) => line.status === 'present').length,
      requiredCount: requirements.filter((line) => line.required).length,
      suggestedCount: requirements.filter((line) => line.status === 'suggested').length,
    },
    tone: missingRequiredCount > 0 ? 'red' : requirements.some((line) => line.status === 'suggested') ? 'yellow' : 'green',
  };
};

export const buildReleaseQualityControlReport = ({
  current,
  now = new Date(),
  previous,
}: {
  current: ReleaseQualitySnapshot;
  now?: Date;
  previous?: ReleaseQualitySnapshot;
}): ReleaseQualityControlReport => {
  const regressions: ReleaseQualityControlReport['regressions'] = [];

  if (previous && current.errorCount > previous.errorCount) {
    regressions.push({
      detail: `${previous.errorCount} -> ${current.errorCount} errores.`,
      id: 'release-errors',
      severity: current.errorCount - previous.errorCount >= 5 ? 'critical' : 'high',
      title: 'Errores aumentaron',
    });
  }

  if (previous && current.bundleSizeKb > previous.bundleSizeKb * 1.15) {
    regressions.push({
      detail: `Bundle ${previous.bundleSizeKb}KB -> ${current.bundleSizeKb}KB.`,
      id: 'release-bundle-size',
      severity: 'medium',
      title: 'Bundle crecio demasiado',
    });
  }

  if (previous && current.performanceScore < previous.performanceScore - 10) {
    regressions.push({
      detail: `Performance ${previous.performanceScore} -> ${current.performanceScore}.`,
      id: 'release-performance',
      severity: 'high',
      title: 'Performance bajo',
    });
  }

  if (current.permissionChangeCount > 0 || current.criticalChangeCount > 0) {
    regressions.push({
      detail: `${current.permissionChangeCount} permiso(s), ${current.criticalChangeCount} cambio(s) critico(s).`,
      id: 'release-critical-changes',
      severity: current.criticalChangeCount > 0 ? 'high' : 'medium',
      title: 'Cambios sensibles en release',
    });
  }

  if (current.e2ePassed <= 0) {
    regressions.push({
      detail: 'Release sin e2e web/mobile confirmado.',
      id: 'release-e2e',
      severity: 'critical',
      title: 'E2E faltante',
    });
  }

  const releaseRisk: GovernanceTone =
    regressions.some((regression) => regression.severity === 'critical' || regression.severity === 'high')
      ? 'red'
      : regressions.length > 0
        ? 'yellow'
        : 'green';

  return {
    generatedAt: now.toISOString(),
    regressions,
    summary: {
      currentVersion: current.appVersion,
      previousVersion: previous?.appVersion,
      regressionCount: regressions.length,
      releaseRisk,
    },
  };
};

export const buildCriticalDependencyCenterReport = ({
  now = new Date(),
  signals = [],
}: {
  now?: Date;
  signals?: CriticalDependencySignal[];
}): CriticalDependencyCenterReport => {
  const defaults: CriticalDependencyKey[] = [
    'supabase',
    'supabase_storage',
    'whatsapp',
    'expo',
    'eas',
    'play_store',
    'async_storage',
    'secure_store',
  ];
  const byKey = new Map(signals.map((signal) => [signal.key, signal]));
  const dependencies = defaults.map<CriticalDependencySignal>((key) =>
    byKey.get(key) ?? {
      checkedAt: now.toISOString(),
      detail: 'Sin check reciente.',
      key,
      status: 'unknown',
    },
  );
  const downCount = dependencies.filter((dependency) => dependency.status === 'down').length;
  const degradedCount = dependencies.filter((dependency) => dependency.status === 'degraded').length;
  const unknownCount = dependencies.filter((dependency) => dependency.status === 'unknown').length;

  return {
    dependencies,
    generatedAt: now.toISOString(),
    summary: {
      degradedCount,
      downCount,
      okCount: dependencies.filter((dependency) => dependency.status === 'ok').length,
      unknownCount,
    },
    tone: downCount > 0 ? 'red' : degradedCount > 0 || unknownCount > 0 ? 'yellow' : 'green',
  };
};

export const buildEvidenceRetentionReport = ({
  now = new Date(),
  policy = DEFAULT_PRIVACY_RETENTION_POLICY,
}: {
  now?: Date;
  policy?: PrivacyRetentionPolicy;
} = {}): EvidenceRetentionReport => {
  const lines: EvidenceRetentionLine[] = [
    {
      action: policy.paymentProofDays <= 180 ? 'redact' : 'review',
      category: 'paymentProofDays',
      detail: `Comprobantes se conservan ${policy.paymentProofDays} dias.`,
      id: 'retention-payment-proofs',
      retentionDays: policy.paymentProofDays,
      risk: policy.paymentProofDays > 365 ? 'red' : policy.paymentProofDays > 180 ? 'yellow' : 'green',
    },
    {
      action: 'keep',
      category: 'paymentHistoryDays',
      detail: `Historial de pagos se conserva ${policy.paymentHistoryDays} dias.`,
      id: 'retention-payment-history',
      retentionDays: policy.paymentHistoryDays,
      risk: 'green',
    },
    {
      action: policy.auditDays >= 365 ? 'keep' : 'review',
      category: 'auditDays',
      detail: `Auditoria se conserva ${policy.auditDays} dias.`,
      id: 'retention-audit',
      retentionDays: policy.auditDays,
      risk: policy.auditDays < 180 ? 'yellow' : 'green',
    },
    {
      action: policy.appErrorDays <= 45 ? 'delete' : 'review',
      category: 'appErrorDays',
      detail: `Errores de app se conservan ${policy.appErrorDays} dias.`,
      id: 'retention-errors',
      retentionDays: policy.appErrorDays,
      risk: policy.appErrorDays > 90 ? 'yellow' : 'green',
    },
    {
      action: policy.backupDays <= 90 ? 'delete' : 'review',
      category: 'backupDays',
      detail: `Backups locales se conservan ${policy.backupDays} dias con minimo ${policy.localBackupMinimum}.`,
      id: 'retention-backups',
      retentionDays: policy.backupDays,
      risk: policy.localBackupMinimum < 2 ? 'yellow' : 'green',
    },
  ];

  return {
    generatedAt: now.toISOString(),
    lines,
    policy,
    summary: {
      deleteCount: lines.filter((line) => line.action === 'delete').length,
      keepCount: lines.filter((line) => line.action === 'keep').length,
      redactCount: lines.filter((line) => line.action === 'redact').length,
      reviewCount: lines.filter((line) => line.action === 'review').length,
    },
  };
};

const sanitizeId = (value: string) => value.replace(/[^0-9a-zA-Z-]+/g, '-').replace(/-+/g, '-').toLowerCase();

const getSnapshotItems = (report: Record<string, unknown>) => {
  if (Array.isArray(report.changes)) {
    return report.changes;
  }

  if (Array.isArray(report.lines)) {
    return report.lines;
  }

  if (Array.isArray(report.incidents)) {
    return report.incidents;
  }

  if (Array.isArray(report.requirements)) {
    return report.requirements;
  }

  if (Array.isArray(report.regressions)) {
    return report.regressions;
  }

  if (Array.isArray(report.dependencies)) {
    return report.dependencies;
  }

  return [];
};

export const createAdminGovernanceSnapshot = ({
  id,
  kind,
  metadata = {},
  report,
  storeId,
}: {
  id?: string;
  kind: AdminGovernanceSnapshotKind;
  metadata?: Record<string, unknown>;
  report: Record<string, unknown> & { generatedAt?: string; summary?: Record<string, unknown> };
  storeId?: string;
}): AdminGovernanceSnapshot => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const generatedAt = report.generatedAt ?? new Date().toISOString();

  return {
    generatedAt,
    id: id ?? `admin-governance-${kind}-${normalizedStoreId}-${sanitizeId(generatedAt).slice(0, 24)}`,
    items: getSnapshotItems(report),
    kind,
    metadata,
    storeId: normalizedStoreId,
    summary: report.summary ?? {},
  };
};
