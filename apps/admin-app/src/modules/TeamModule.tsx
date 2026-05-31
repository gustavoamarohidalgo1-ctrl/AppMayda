import type { ComponentProps, ComponentType, Dispatch, SetStateAction } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Calculator,
  CircleDollarSign,
  KeyRound,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  UserPlus,
  Users,
} from 'lucide-react-native';

import { ALL_STORES_SCOPE_ID, AdminMetricGrid, formatCurrency, normalizeStoreId } from '@appmayda/shared/admin';
import type { AdminRole, AdminSecurityGovernanceReport, AdminTeamMember, CriticalApprovalRequest, CriticalApprovalRequestStatus, GoalsBonusesReport } from '@appmayda/shared/admin';
import { adminPermissions, getRolePermissions, roleLabels } from '@appmayda/shared/admin';
import type { AdminStoreScopeOption } from '../shell/AdminDataProvider';
import type { AdminStyles } from '../types/admin';

type AdminFieldComponent = ComponentType<ComponentProps<typeof TextInput> & { label: string }>;

export type TeamModuleProps = {
  AdminField: AdminFieldComponent;
  approvalRequests: CriticalApprovalRequest[];
  canManageTeam: boolean;
  currentAdminEmail?: string;
  EmptyAdminState: ComponentType<{ text: string; title: string }>;
  goalsBonusesReport: GoalsBonusesReport;
  removeTeamMember: (member: AdminTeamMember) => void;
  resolveApprovalRequest: (requestId: string, status: Extract<CriticalApprovalRequestStatus, 'approved' | 'rejected'>) => void;
  securityGovernanceReport: AdminSecurityGovernanceReport;
  setTeamDraftEmail: Dispatch<SetStateAction<string>>;
  setTeamDraftRole: Dispatch<SetStateAction<AdminRole>>;
  setTeamDraftStoreId: Dispatch<SetStateAction<string>>;
  styles: AdminStyles;
  teamDraftEmail: string;
  teamDraftRole: AdminRole;
  teamDraftStoreId: string;
  teamMembers: AdminTeamMember[];
  storeOptions: AdminStoreScopeOption[];
  upsertTeamMember: (email: string, role: AdminRole, storeId?: string) => void;
};

export function TeamModule({
  AdminField,
  approvalRequests,
  canManageTeam,
  currentAdminEmail,
  EmptyAdminState,
  goalsBonusesReport,
  removeTeamMember,
  resolveApprovalRequest,
  securityGovernanceReport,
  setTeamDraftEmail,
  setTeamDraftRole,
  setTeamDraftStoreId,
  styles,
  teamDraftEmail,
  teamDraftRole,
  teamDraftStoreId,
  teamMembers,
  storeOptions,
  upsertTeamMember,
}: TeamModuleProps) {
  if (!canManageTeam) {
    return <EmptyAdminState title="Acceso limitado" text="Solo el dueno puede gestionar el equipo." />;
  }

  const assignmentStoreOptions = storeOptions.filter((store) => store.id !== ALL_STORES_SCOPE_ID);

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Equipo</Text>
          <Text style={styles.sectionCaption}>Usuarios autorizados y roles del panel</Text>
        </View>
        <Users color="#0f766e" size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Nuevo acceso</Text>
            <Text style={styles.controlTitle}>Invitar usuario admin</Text>
          </View>
          <UserPlus color="#0f172a" size={21} strokeWidth={2.5} />
        </View>
        <AdminField
          autoCapitalize="none"
          keyboardType="email-address"
          label="Correo creado en Supabase Auth"
          placeholder="ventas@tu-tienda.com"
          value={teamDraftEmail}
          onChangeText={setTeamDraftEmail}
        />
        <TeamRolePicker selectedRole={teamDraftRole} styles={styles} onSelectRole={setTeamDraftRole} />
        <TeamStorePicker
          options={assignmentStoreOptions}
          selectedStoreId={teamDraftStoreId}
          styles={styles}
          onSelectStore={setTeamDraftStoreId}
        />
        <Pressable style={styles.primaryButton} onPress={() => upsertTeamMember(teamDraftEmail, teamDraftRole, teamDraftStoreId)}>
          <UserPlus color="#ffffff" size={17} strokeWidth={2.7} />
          <Text style={styles.primaryButtonText}>Guardar acceso</Text>
        </Pressable>
      </View>

      <AdminMetricGrid
        items={[
          {
            icon: <BadgeCheck color="#0f766e" size={20} />,
            label: 'Duenos',
            value: String(teamMembers.filter((member) => member.role === 'owner').length),
          },
          {
            icon: <ShoppingBag color="#2563eb" size={20} />,
            label: 'Vendedores',
            value: String(teamMembers.filter((member) => member.role === 'seller').length),
          },
          {
            icon: <CircleDollarSign color="#0f766e" size={20} />,
            label: 'Cajeros',
            value: String(teamMembers.filter((member) => member.role === 'cashier').length),
          },
          {
            icon: <Calculator color="#7c3aed" size={20} />,
            label: 'Contadores',
            value: String(teamMembers.filter((member) => member.role === 'accountant').length),
          },
          {
            icon: <Truck color="#b45309" size={20} />,
            label: 'Repartidores',
            value: String(teamMembers.filter((member) => member.role === 'courier').length),
          },
          {
            icon: <Users color="#0f172a" size={20} />,
            label: 'Total',
            value: String(teamMembers.length),
          },
        ]}
      />

      <SecurityGovernancePanel report={securityGovernanceReport} styles={styles} />

      <ApprovalInboxPanel
        requests={approvalRequests}
        styles={styles}
        onResolve={resolveApprovalRequest}
      />

      <GoalsBonusesPanel report={goalsBonusesReport} styles={styles} />

      <View style={styles.listStack}>
        {teamMembers.length > 0 ? (
          teamMembers.map((member) => (
            <TeamMemberCard
              key={member.email}
              isCurrentUser={currentAdminEmail?.toLowerCase() === member.email}
              member={member}
              styles={styles}
              storeOptions={assignmentStoreOptions}
              onChangeRole={(role) => upsertTeamMember(member.email, role, member.storeId)}
              onChangeStore={(storeId) => upsertTeamMember(member.email, member.role, storeId)}
              onRemove={() => removeTeamMember(member)}
            />
          ))
        ) : (
          <EmptyAdminState title="Sin usuarios" text="Agrega al menos un dueno para administrar el panel." />
        )}
      </View>
    </ScrollView>
  );
}

function ApprovalInboxPanel({
  onResolve,
  requests,
  styles,
}: {
  onResolve: (requestId: string, status: Extract<CriticalApprovalRequestStatus, 'approved' | 'rejected'>) => void;
  requests: CriticalApprovalRequest[];
  styles: AdminStyles;
}) {
  const pendingRequests = requests.filter((request) => request.status === 'pending_owner');
  const formatEvidence = (request: CriticalApprovalRequest) =>
    Object.entries(request.evidence ?? {})
      .map(([key, value]) => `${key}: ${String(value ?? '')}`)
      .join(' · ');
  const statusLabel: Record<CriticalApprovalRequestStatus, string> = {
    approved: 'Aprobado',
    blocked: 'Bloqueado',
    pending_owner: 'Pendiente',
    rejected: 'Rechazado',
  };

  return (
    <View style={styles.analyticsPanel} testID="admin-approval-inbox">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Aprobaciones</Text>
          <Text style={styles.controlTitle}>Bandeja de acciones criticas</Text>
        </View>
        <BadgeCheck color={pendingRequests.length > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <BadgeCheck color="#b45309" size={20} />, label: 'Pendientes', value: String(pendingRequests.length) },
          { icon: <ShieldCheck color="#0f766e" size={20} />, label: 'Aprobadas', value: String(requests.filter((request) => request.status === 'approved').length) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Rechazadas', value: String(requests.filter((request) => request.status === 'rejected').length) },
          { icon: <AlertTriangle color="#64748b" size={20} />, label: 'Bloqueadas', value: String(requests.filter((request) => request.status === 'blocked').length) },
        ]}
      />

      {requests.length === 0 ? (
        <Text style={styles.emptyInlineText}>Las aprobaciones criticas quedaran registradas aqui.</Text>
      ) : (
        <View style={styles.diagnosticsList}>
          {requests.slice(0, 8).map((request) => (
            <View key={request.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{request.requirement.title}</Text>
                <Text style={styles.reportMeta}>
                  {request.requestedBy} · {request.requestedRole} · {statusLabel[request.status]}
                </Text>
                <Text style={styles.reportMeta}>{request.requirement.detail}</Text>
                <Text style={styles.reportMeta}>{request.reason || 'Sin motivo registrado'}</Text>
                {formatEvidence(request) ? (
                  <Text style={styles.reportMeta}>Evidencia: {formatEvidence(request)}</Text>
                ) : null}
              </View>
              {request.status === 'pending_owner' ? (
                <View style={styles.bulkActions}>
                  <Pressable style={styles.secondaryAction} onPress={() => onResolve(request.id, 'approved')}>
                    <BadgeCheck color="#0f172a" size={15} />
                    <Text style={styles.secondaryActionText}>Aprobar</Text>
                  </Pressable>
                  <Pressable style={styles.dangerAction} onPress={() => onResolve(request.id, 'rejected')}>
                    <AlertTriangle color="#b42318" size={15} />
                    <Text style={styles.dangerActionText}>Rechazar</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={request.status === 'approved' ? styles.reportProfit : styles.reportWarning}>
                  {statusLabel[request.status]}
                </Text>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function SecurityGovernancePanel({
  report,
  styles,
}: {
  report: AdminSecurityGovernanceReport;
  styles: AdminStyles;
}) {
  const riskColor = report.riskLevel === 'high' ? '#b42318' : report.riskLevel === 'medium' ? '#b45309' : '#0f766e';
  const currentEnabledPermissions = report.currentRolePermissions.filter((permission) => permission.enabled);

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Gobierno admin</Text>
          <Text style={styles.controlTitle}>Seguridad y permisos</Text>
        </View>
        <ShieldCheck color={riskColor} size={22} strokeWidth={2.5} />
      </View>
      <AdminMetricGrid
        items={[
          {
            icon: <KeyRound color="#0f766e" size={20} />,
            label: 'Permisos',
            value: String(report.summary.permissionCount),
          },
          {
            icon: <AlertTriangle color="#b42318" size={20} />,
            label: 'Alto riesgo',
            value: String(report.summary.highRiskEventCount),
          },
          {
            icon: <ShieldCheck color={riskColor} size={20} />,
            label: 'Login',
            value: report.loginGuard.isLocked ? 'Bloqueado' : 'Activo',
          },
          {
            icon: <Users color="#2563eb" size={20} />,
            label: 'Sesiones',
            value: String(report.summary.sessionEventCount),
          },
          {
            icon: <Building2 color="#b45309" size={20} />,
            label: 'Sucursales',
            value: String(report.storeScopes.length),
          },
          {
            icon: <BadgeCheck color="#0f172a" size={20} />,
            label: 'Sensibles',
            value: String(report.summary.sensitiveActionCount),
          },
        ]}
      />

      <View style={styles.diagnosticsList}>
        <Text style={styles.reportName}>Permisos de la sesion actual</Text>
        <Text style={styles.reportMeta}>
          {currentEnabledPermissions.slice(0, 8).map((permission) => permission.label).join(', ')}
        </Text>
      </View>

      <View style={styles.diagnosticsList} testID="admin-current-blocked-actions">
        <Text style={styles.reportName}>Acciones bloqueadas para tu rol</Text>
        {report.currentRoleBlockedActions.slice(0, 5).map((action) => (
          <View key={`blocked-current-${action.permission}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text style={styles.reportName}>{action.label}</Text>
              <Text style={styles.reportMeta}>{action.reason}</Text>
            </View>
            <Text style={styles.reportWarning}>Bloqueado</Text>
          </View>
        ))}
        {report.currentRoleBlockedActions.length === 0 ? (
          <Text style={styles.emptyInlineText}>Tu rol actual no tiene acciones bloqueadas.</Text>
        ) : null}
      </View>

      <View style={styles.diagnosticsList}>
        {report.roleMatrix.map((role) => (
          <View key={`security-role-${role.role}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text style={styles.reportName}>{role.roleLabel}</Text>
              <Text style={styles.reportMeta}>
                {role.activeUsers} usuario(s) · {role.grantedCount} activos · {role.blockedActions.length} bloqueados
              </Text>
            </View>
            <Text style={styles.reportRevenue}>{role.grantedCount}</Text>
          </View>
        ))}
      </View>

      <View style={styles.alertRunbook}>
        {report.sensitiveActions.slice(0, 5).map((action) => (
          <Text key={`sensitive-${action.action}`} style={styles.alertRunbookStep}>
            {action.label}: confirmacion fuerte y auditoria critica.
          </Text>
        ))}
      </View>

      {report.sessionHistory.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.sessionHistory.slice(0, 4).map((session) => (
            <View key={`security-session-${session.id}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{session.actorEmail}</Text>
                <Text style={styles.reportMeta}>
                  {session.action.replace(/_/g, ' ')} · {session.storeId} · {session.deviceId}
                </Text>
              </View>
              {session.riskLevel === 'high' ? (
                <Text style={styles.reportWarning}>Alto</Text>
              ) : (
                <Text style={styles.reportProfit}>OK</Text>
              )}
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>La historia de sesiones aparecera aqui cuando haya actividad.</Text>
      )}
    </View>
  );
}

const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

function GoalsBonusesPanel({
  report,
  styles,
}: {
  report: GoalsBonusesReport;
  styles: AdminStyles;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-goals-bonuses-engine">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Metas y bonos</Text>
          <Text style={styles.controlTitle}>Ventas, margen, calidad y caja</Text>
        </View>
        <CircleDollarSign color={report.summary.eligibleCount > 0 ? '#0f766e' : '#b45309'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Users color="#2563eb" size={20} />, label: 'Equipo', value: String(report.summary.memberCount) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Elegibles', value: String(report.summary.eligibleCount) },
          { icon: <CircleDollarSign color="#0f766e" size={20} />, label: 'Bono', value: formatCurrency(report.summary.bonusPool) },
          { icon: <Calculator color="#7c3aed" size={20} />, label: 'Metas', value: String(report.summary.goalCount) },
          { icon: <ShieldCheck color="#0f172a" size={20} />, label: 'Score top', value: String(report.summary.highestScore) },
          { icon: <Users color="#b45309" size={20} />, label: 'Top', value: report.summary.topMemberEmail?.split('@')[0] ?? 'N/D' },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 7).map((line) => (
            <View key={`goal-bonus-${line.email}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.email}</Text>
                <Text style={styles.reportMeta}>
                  {roleLabels[line.role]} · {line.storeId} · score {line.score} · bono {formatCurrency(line.bonusAmount)}
                </Text>
                <Text style={styles.reportMeta}>
                  ventas {formatPercent(line.sales.progress)} · margen {formatPercent(line.margin.progress)} · calidad {formatPercent(line.quality.progress)} · puntualidad {formatPercent(line.punctuality.progress)}
                </Text>
                <Text style={styles.reportMeta}>{line.recommendation}</Text>
              </View>
              <Text style={line.bonusAmount > 0 ? styles.reportRevenue : styles.reportWarning}>
                {line.blockers.length > 0 ? line.blockers.length : 'OK'}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Agrega usuarios para calcular metas y bonos por rol.</Text>
      )}
    </View>
  );
}

function TeamStorePicker({
  onSelectStore,
  options,
  selectedStoreId,
  styles,
}: {
  onSelectStore: (storeId: string) => void;
  options: AdminStoreScopeOption[];
  selectedStoreId?: string;
  styles: AdminStyles;
}) {
  const normalizedSelectedStoreId = normalizeStoreId(selectedStoreId);

  return (
    <View style={styles.teamRolePicker}>
      {options.map((store) => {
        const isSelected = normalizeStoreId(store.id) === normalizedSelectedStoreId;

        return (
          <Pressable
            key={store.id}
            style={[styles.teamRoleOption, isSelected && styles.teamRoleOptionActive]}
            onPress={() => onSelectStore(store.id)}
          >
            <Text style={[styles.teamRoleLabel, isSelected && styles.teamRoleLabelActive]}>{store.label}</Text>
            <Text style={[styles.teamRoleDescription, isSelected && styles.teamRoleDescriptionActive]}>
              {store.meta}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function TeamRolePicker({
  onSelectRole,
  selectedRole,
  styles,
}: {
  onSelectRole: (role: AdminRole) => void;
  selectedRole: AdminRole;
  styles: AdminStyles;
}) {
  const roleDescriptions: Record<AdminRole, string> = {
    accountant: 'Reportes y auditoria',
    cashier: 'Caja y pagos',
    courier: 'Solo pedidos',
    owner: 'Todo el sistema',
    seller: 'Ventas y catalogo',
  };

  return (
    <View style={styles.teamRolePicker}>
      {(['owner', 'seller', 'cashier', 'courier', 'accountant'] as AdminRole[]).map((role) => {
        const isSelected = selectedRole === role;

        return (
          <Pressable
            key={role}
            style={[styles.teamRoleOption, isSelected && styles.teamRoleOptionActive]}
            onPress={() => onSelectRole(role)}
          >
            <Text style={[styles.teamRoleLabel, isSelected && styles.teamRoleLabelActive]}>{roleLabels[role]}</Text>
            <Text style={[styles.teamRoleDescription, isSelected && styles.teamRoleDescriptionActive]}>
              {roleDescriptions[role]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function TeamMemberCard({
  isCurrentUser,
  member,
  onChangeRole,
  onChangeStore,
  onRemove,
  styles,
  storeOptions,
}: {
  isCurrentUser: boolean;
  member: AdminTeamMember;
  onChangeRole: (role: AdminRole) => void;
  onChangeStore: (storeId: string) => void;
  onRemove: () => void;
  styles: AdminStyles;
  storeOptions: AdminStoreScopeOption[];
}) {
  const memberStore = storeOptions.find((store) => normalizeStoreId(store.id) === normalizeStoreId(member.storeId));
  const activePermissions = getRolePermissions(member.role);
  const blockedPermissions = adminPermissions.filter((permission) => !activePermissions.includes(permission));

  return (
    <View style={styles.teamMemberCard}>
      <View style={styles.teamMemberTop}>
        <View style={styles.teamMemberAvatar}>
          <Users color="#0f766e" size={18} strokeWidth={2.5} />
        </View>
        <View style={styles.teamMemberCopy}>
          <Text numberOfLines={1} style={styles.teamMemberEmail}>
            {member.email}
          </Text>
          <Text style={styles.teamMemberMeta}>
            {roleLabels[member.role]}{isCurrentUser ? ' - sesion actual' : ''}
          </Text>
          <Text style={styles.teamMemberMeta}>
            Sucursal: {memberStore?.label ?? normalizeStoreId(member.storeId)}
          </Text>
        </View>
        <View style={styles.teamMemberRolePill}>
          <Text style={styles.teamMemberRoleText}>{roleLabels[member.role]}</Text>
        </View>
      </View>

      <TeamRolePicker selectedRole={member.role} styles={styles} onSelectRole={onChangeRole} />
      <View style={styles.teamMemberTop}>
        <View style={styles.teamMemberAvatar}>
          <Building2 color="#0f766e" size={18} strokeWidth={2.5} />
        </View>
        <View style={styles.teamMemberCopy}>
          <Text style={styles.teamMemberEmail}>Alcance de tienda</Text>
          <Text style={styles.teamMemberMeta}>{memberStore?.label ?? normalizeStoreId(member.storeId)}</Text>
        </View>
      </View>
      <TeamStorePicker
        options={storeOptions}
        selectedStoreId={member.storeId}
        styles={styles}
        onSelectStore={onChangeStore}
      />

      <View style={styles.diagnosticsList} testID={`admin-member-permissions-${member.email}`}>
        <Text style={styles.reportName}>Permisos activos</Text>
        <Text style={styles.reportMeta}>
          {activePermissions.slice(0, 6).map((permission) => permission.replace(/\./g, ' ')).join(', ')}
        </Text>
        <Text style={styles.reportName}>Bloqueos visibles</Text>
        <Text style={styles.reportMeta}>
          {blockedPermissions.length === 0
            ? 'Sin bloqueos para este rol.'
            : blockedPermissions.slice(0, 4).map((permission) => `${permission.replace(/\./g, ' ')}: rol ${roleLabels[member.role]} no autorizado`).join(' · ')}
        </Text>
      </View>

      <Pressable style={styles.teamDangerButton} onPress={onRemove}>
        <Trash2 color="#b42318" size={15} strokeWidth={2.6} />
        <Text style={styles.teamDangerText}>Quitar acceso</Text>
      </Pressable>
    </View>
  );
}
