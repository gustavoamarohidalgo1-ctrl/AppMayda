import type { AdminRole } from './adminAuthService';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_TEAM_STORAGE_KEY = '@appmayda/admin-team';

export type AdminTeamMember = {
  createdAt: string;
  email: string;
  role: AdminRole;
  storeId?: string;
};

type SupabaseAdminTeamMember = {
  created_at: string;
  email: string;
  role: AdminRole | null;
  store_id?: string | null;
};

const fallbackTeam: AdminTeamMember[] = [
  {
    createdAt: new Date().toISOString(),
    email: 'dueno@mayda.local',
    role: 'owner',
    storeId: 'main',
  },
  {
    createdAt: new Date().toISOString(),
    email: 'ventas@mayda.local',
    role: 'seller',
    storeId: 'main',
  },
  {
    createdAt: new Date().toISOString(),
    email: 'caja@mayda.local',
    role: 'cashier',
    storeId: 'main',
  },
  {
    createdAt: new Date().toISOString(),
    email: 'reparto@mayda.local',
    role: 'courier',
    storeId: 'main',
  },
  {
    createdAt: new Date().toISOString(),
    email: 'contabilidad@mayda.local',
    role: 'accountant',
    storeId: 'main',
  },
];

const fromSupabaseMember = (member: SupabaseAdminTeamMember): AdminTeamMember => ({
  createdAt: member.created_at,
  email: member.email,
  role: member.role ?? 'seller',
  storeId: normalizeStoreId(member.store_id),
});

const toSupabaseMember = (member: AdminTeamMember) => ({
  created_at: member.createdAt,
  email: member.email,
  role: member.role,
  store_id: normalizeStoreId(member.storeId),
});

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const sortTeam = (members: AdminTeamMember[]) =>
  [...members].sort((first, second) => {
    const roleOrder: Record<AdminRole, number> = { owner: 0, seller: 1, cashier: 2, courier: 3, accountant: 4 };
    const roleDelta = roleOrder[first.role] - roleOrder[second.role];

    return roleDelta || first.email.localeCompare(second.email);
  });

const loadLocalTeamMembers = async () => {
  const storedMembers = await readJsonStorage<AdminTeamMember[] | null>(ADMIN_TEAM_STORAGE_KEY, null);

  if (!storedMembers) {
    await writeJsonStorage(ADMIN_TEAM_STORAGE_KEY, fallbackTeam);
    return fallbackTeam;
  }

  return sortTeam(storedMembers.map((member) => ({ ...member, storeId: normalizeStoreId(member.storeId) })));
};

const saveLocalTeamMembers = async (members: AdminTeamMember[]) => {
  const sortedMembers = sortTeam(members);

  await writeJsonStorage(ADMIN_TEAM_STORAGE_KEY, sortedMembers);
  return sortedMembers;
};

export const loadAdminTeamMembers = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseAdminTeamMember[]>('admin_users?select=*&order=email.asc');
      return sortTeam(rows.map(fromSupabaseMember));
    } catch {
      // Local team keeps the owner panel usable while Supabase policies are being applied.
    }
  }

  return loadLocalTeamMembers();
};

export const saveAdminTeamMember = async (email: string, role: AdminRole, storeId?: string) => {
  const normalizedEmail = normalizeEmail(email);
  const currentMembers = await loadLocalTeamMembers();
  const existingMember = currentMembers.find((member) => member.email === normalizedEmail);
  const nextMember: AdminTeamMember = {
    createdAt: existingMember?.createdAt ?? new Date().toISOString(),
    email: normalizedEmail,
    role,
    storeId: normalizeStoreId(storeId ?? existingMember?.storeId),
  };
  const nextMembers = currentMembers.some((member) => member.email === normalizedEmail)
    ? currentMembers.map((member) => (member.email === normalizedEmail ? nextMember : member))
    : [nextMember, ...currentMembers];

  await saveLocalTeamMembers(nextMembers);

  if (isSupabaseConfigured()) {
    const rows = await supabaseFetch<SupabaseAdminTeamMember[]>('admin_users?on_conflict=email', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: toSupabaseMember(nextMember),
    });

    return rows[0] ? fromSupabaseMember(rows[0]) : nextMember;
  }

  return nextMember;
};

export const deleteAdminTeamMember = async (email: string) => {
  const normalizedEmail = normalizeEmail(email);
  const currentMembers = await loadLocalTeamMembers();

  await saveLocalTeamMembers(currentMembers.filter((member) => member.email !== normalizedEmail));

  if (!isSupabaseConfigured()) {
    return;
  }

  await supabaseFetch(`admin_users?email=eq.${encodeURIComponent(normalizedEmail)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
};
