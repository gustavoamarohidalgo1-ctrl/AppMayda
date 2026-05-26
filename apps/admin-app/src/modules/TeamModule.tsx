import type { ComponentProps, ComponentType, Dispatch, SetStateAction } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  BadgeCheck,
  Calculator,
  CircleDollarSign,
  ShoppingBag,
  Trash2,
  Truck,
  UserPlus,
  Users,
} from 'lucide-react-native';

import { AdminMetricGrid } from '@appmayda/shared/admin';
import type { AdminRole, AdminTeamMember } from '@appmayda/shared/admin';
import { roleLabels } from '@appmayda/shared/admin';
import type { AdminStyles } from '../types/admin';

type AdminFieldComponent = ComponentType<ComponentProps<typeof TextInput> & { label: string }>;

export type TeamModuleProps = {
  AdminField: AdminFieldComponent;
  canManageTeam: boolean;
  currentAdminEmail?: string;
  EmptyAdminState: ComponentType<{ text: string; title: string }>;
  removeTeamMember: (member: AdminTeamMember) => void;
  setTeamDraftEmail: Dispatch<SetStateAction<string>>;
  setTeamDraftRole: Dispatch<SetStateAction<AdminRole>>;
  styles: AdminStyles;
  teamDraftEmail: string;
  teamDraftRole: AdminRole;
  teamMembers: AdminTeamMember[];
  upsertTeamMember: (email: string, role: AdminRole) => void;
};

export function TeamModule({
  AdminField,
  canManageTeam,
  currentAdminEmail,
  EmptyAdminState,
  removeTeamMember,
  setTeamDraftEmail,
  setTeamDraftRole,
  styles,
  teamDraftEmail,
  teamDraftRole,
  teamMembers,
  upsertTeamMember,
}: TeamModuleProps) {
  if (!canManageTeam) {
    return <EmptyAdminState title="Acceso limitado" text="Solo el dueno puede gestionar el equipo." />;
  }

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
        <Pressable style={styles.primaryButton} onPress={() => upsertTeamMember(teamDraftEmail, teamDraftRole)}>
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

      <View style={styles.listStack}>
        {teamMembers.length > 0 ? (
          teamMembers.map((member) => (
            <TeamMemberCard
              key={member.email}
              isCurrentUser={currentAdminEmail?.toLowerCase() === member.email}
              member={member}
              styles={styles}
              onChangeRole={(role) => upsertTeamMember(member.email, role)}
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
  onRemove,
  styles,
}: {
  isCurrentUser: boolean;
  member: AdminTeamMember;
  onChangeRole: (role: AdminRole) => void;
  onRemove: () => void;
  styles: AdminStyles;
}) {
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
        </View>
        <View style={styles.teamMemberRolePill}>
          <Text style={styles.teamMemberRoleText}>{roleLabels[member.role]}</Text>
        </View>
      </View>

      <TeamRolePicker selectedRole={member.role} styles={styles} onSelectRole={onChangeRole} />

      <Pressable style={styles.teamDangerButton} onPress={onRemove}>
        <Trash2 color="#b42318" size={15} strokeWidth={2.6} />
        <Text style={styles.teamDangerText}>Quitar acceso</Text>
      </Pressable>
    </View>
  );
}
