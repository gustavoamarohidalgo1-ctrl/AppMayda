import type { FeatureFlagConfig, FeatureFlagKey } from './featureFlags';
import type { AdminGlobalSearchResult } from './adminGlobalSearch';
import type { AdminTab } from './adminPermissions';
import { normalizeAdminSearchText } from './adminPerformance';

export type AdminCommandPaletteAction =
  | 'close_cash'
  | 'create_product'
  | 'export_orders'
  | 'generate_snapshot'
  | 'open_conflict_center'
  | 'open_entity'
  | 'open_pending_approvals'
  | 'search_payment_proof'
  | 'sync_pending';

export type AdminCommandPaletteKind = 'command' | 'entity';

export type AdminCommandPaletteItem = {
  action: AdminCommandPaletteAction;
  detail: string;
  disabled?: boolean;
  entityId?: string;
  id: string;
  kind: AdminCommandPaletteKind;
  priority: number;
  reason?: string;
  searchTerm: string;
  targetTab: AdminTab;
  title: string;
};

type BuildAdminCommandPaletteInput = {
  canCloseCash?: boolean;
  featureFlags?: FeatureFlagConfig;
  globalSearchResults?: AdminGlobalSearchResult[];
  limit?: number;
  pendingApprovalCount?: number;
  pendingConflictCount?: number;
  query: string;
};

type StaticCommandDefinition = Omit<AdminCommandPaletteItem, 'detail' | 'disabled' | 'reason'> & {
  detail: (input: BuildAdminCommandPaletteInput) => string;
  disabled?: (input: BuildAdminCommandPaletteInput) => boolean;
  featureFlag?: FeatureFlagKey;
  keywords: string[];
  reason?: (input: BuildAdminCommandPaletteInput) => string | undefined;
};

const isFlagDisabled = (featureFlags: FeatureFlagConfig | undefined, flag: FeatureFlagKey | undefined) => {
  if (!flag) {
    return false;
  }

  const value = featureFlags?.[flag];

  return value === false || (typeof value === 'object' && value.enabled === false);
};

const staticCommands: StaticCommandDefinition[] = [
  {
    action: 'create_product',
    detail: () => 'Abrir formulario de producto.',
    id: 'command-create-product',
    kind: 'command',
    keywords: ['crear producto', 'nuevo producto', 'catalogo', 'stock'],
    priority: 90,
    searchTerm: 'crear producto nuevo catalogo stock',
    targetTab: 'products',
    title: 'Crear producto',
  },
  {
    action: 'close_cash',
    detail: () => 'Abrir cierre de caja del dia.',
    disabled: (input) => input.canCloseCash === false,
    id: 'command-close-cash',
    kind: 'command',
    keywords: ['cerrar caja', 'cierre caja', 'cuadre', 'efectivo'],
    priority: 88,
    reason: () => 'Caja no disponible para cerrar en este contexto.',
    searchTerm: 'cerrar caja cierre cuadre efectivo',
    targetTab: 'finance',
    title: 'Cerrar caja',
  },
  {
    action: 'generate_snapshot',
    detail: () => 'Generar snapshot de reportes.',
    featureFlag: 'snapshots',
    id: 'command-generate-snapshot',
    kind: 'command',
    keywords: ['generar snapshot', 'reporte', 'resumen', 'historico'],
    priority: 86,
    reason: () => 'Snapshots desactivados por feature flag.',
    searchTerm: 'generar snapshot reporte resumen historico',
    targetTab: 'reports',
    title: 'Generar snapshot',
  },
  {
    action: 'search_payment_proof',
    detail: () => 'Buscar operacion o comprobante.',
    id: 'command-search-payment-proof',
    kind: 'command',
    keywords: ['buscar comprobante', 'operacion', 'pago', 'yape', 'plin'],
    priority: 82,
    searchTerm: 'buscar comprobante operacion pago yape plin',
    targetTab: 'orders',
    title: 'Buscar comprobante',
  },
  {
    action: 'open_conflict_center',
    detail: (input) => `${input.pendingConflictCount ?? 0} conflicto(s) offline pendiente(s).`,
    id: 'command-open-conflicts',
    kind: 'command',
    keywords: ['conflictos offline', 'local remoto', 'resolver conflicto', 'sync'],
    priority: 80,
    searchTerm: 'conflictos offline local remoto resolver sync',
    targetTab: 'dashboard',
    title: 'Centro de conflictos offline',
  },
  {
    action: 'sync_pending',
    detail: () => 'Reintentar acciones pendientes.',
    id: 'command-sync-pending',
    kind: 'command',
    keywords: ['sincronizar pendientes', 'reintentar', 'outbox', 'offline'],
    priority: 78,
    searchTerm: 'sincronizar pendientes reintentar outbox offline',
    targetTab: 'dashboard',
    title: 'Sincronizar pendientes',
  },
  {
    action: 'open_pending_approvals',
    detail: (input) => `${input.pendingApprovalCount ?? 0} aprobacion(es) pendiente(s).`,
    id: 'command-open-approvals',
    kind: 'command',
    keywords: ['aprobaciones', 'pendientes', 'dueno', 'riesgo'],
    priority: 76,
    searchTerm: 'aprobaciones pendientes dueno riesgo',
    targetTab: 'team',
    title: 'Aprobaciones pendientes',
  },
  {
    action: 'export_orders',
    detail: () => 'Exportar pedidos filtrados.',
    featureFlag: 'exports',
    id: 'command-export-orders',
    kind: 'command',
    keywords: ['exportar pedidos', 'excel', 'csv', 'descargar'],
    priority: 72,
    reason: () => 'Exportaciones desactivadas por feature flag.',
    searchTerm: 'exportar pedidos excel csv descargar',
    targetTab: 'orders',
    title: 'Exportar pedidos',
  },
];

const matchesQuery = (item: Pick<AdminCommandPaletteItem, 'detail' | 'searchTerm' | 'title'>, query: string) =>
  normalizeAdminSearchText([item.title, item.detail, item.searchTerm].join(' ')).includes(query);

const fromStaticCommand = (
  command: StaticCommandDefinition,
  input: BuildAdminCommandPaletteInput,
): AdminCommandPaletteItem => {
  const flagDisabled = isFlagDisabled(input.featureFlags, command.featureFlag);
  const commandDisabled = command.disabled?.(input) ?? false;

  return {
    action: command.action,
    detail: command.detail(input),
    disabled: flagDisabled || commandDisabled,
    id: command.id,
    kind: command.kind,
    priority: command.priority,
    reason: flagDisabled || commandDisabled ? command.reason?.(input) : undefined,
    searchTerm: command.searchTerm,
    targetTab: command.targetTab,
    title: command.title,
  };
};

const fromGlobalSearchResult = (result: AdminGlobalSearchResult): AdminCommandPaletteItem => ({
  action: 'open_entity',
  detail: result.detail,
  entityId: result.entityId,
  id: `palette-${result.id}`,
  kind: 'entity',
  priority: 50,
  searchTerm: result.searchTerm,
  targetTab: result.targetTab,
  title: result.title,
});

export const buildAdminCommandPalette = (
  input: BuildAdminCommandPaletteInput,
) => {
  const query = normalizeAdminSearchText(input.query);
  const safeLimit = Math.max(1, Math.min(40, Math.floor(input.limit ?? 12) || 12));
  const commandItems = staticCommands
    .map((command) => fromStaticCommand(command, input))
    .filter((item) => query.length === 0 || matchesQuery(item, query));
  const entityItems = (input.globalSearchResults ?? [])
    .map(fromGlobalSearchResult)
    .filter((item) => query.length === 0 || matchesQuery(item, query));
  const items = [...commandItems, ...entityItems]
    .sort((first, second) => second.priority - first.priority || first.title.localeCompare(second.title))
    .slice(0, safeLimit);

  return {
    items,
    query,
    summary: {
      commandCount: items.filter((item) => item.kind === 'command').length,
      disabledCount: items.filter((item) => item.disabled).length,
      entityCount: items.filter((item) => item.kind === 'entity').length,
      totalCount: items.length,
    },
  };
};
