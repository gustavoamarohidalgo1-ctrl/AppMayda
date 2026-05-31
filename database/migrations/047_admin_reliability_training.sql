-- Admin reliability layer for runtime data contracts, operational replay,
-- role simulations, internal support, safe debug bundles, synthetic checks,
-- release gates and team training.

create table if not exists public.admin_reliability_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  snapshot_type text not null check (snapshot_type in (
    'data_contracts',
    'internal_support',
    'operational_replay',
    'release_gate',
    'role_change_simulation',
    'safe_debug_bundle',
    'synthetic_monitoring',
    'team_training'
  )),
  generated_at timestamptz not null default now(),
  summary jsonb not null default '{}'::jsonb,
  items jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_reliability_snapshots_store_type_generated_idx
on public.admin_reliability_snapshots(store_id, snapshot_type, generated_at desc);

alter table public.admin_reliability_snapshots enable row level security;
grant select, insert, update, delete on public.admin_reliability_snapshots to authenticated;

drop policy if exists "Admins can read reliability snapshots" on public.admin_reliability_snapshots;
create policy "Admins can read reliability snapshots"
on public.admin_reliability_snapshots for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage reliability snapshots" on public.admin_reliability_snapshots;
create policy "Managers can manage reliability snapshots"
on public.admin_reliability_snapshots for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'accountant']));

create table if not exists public.admin_internal_support_cases (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  case_type text not null check (case_type in ('app_error', 'cash', 'claim', 'payment', 'stock', 'sync')),
  severity text not null default 'medium' check (severity in ('critical', 'high', 'medium', 'low')),
  status text not null default 'open' check (status in ('open', 'review', 'resolved', 'ignored')),
  entity_type text not null default '',
  entity_id text not null default '',
  title text not null,
  detail text not null default '',
  evidence jsonb not null default '{}'::jsonb,
  assigned_to text,
  source_snapshot_id text references public.admin_reliability_snapshots(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_internal_support_cases_store_status_idx
on public.admin_internal_support_cases(store_id, status, severity, updated_at desc);

drop trigger if exists admin_internal_support_cases_set_updated_at on public.admin_internal_support_cases;
create trigger admin_internal_support_cases_set_updated_at
before update on public.admin_internal_support_cases
for each row
execute function public.set_updated_at();

alter table public.admin_internal_support_cases enable row level security;
grant select, insert, update, delete on public.admin_internal_support_cases to authenticated;

drop policy if exists "Admins can read internal support cases" on public.admin_internal_support_cases;
create policy "Admins can read internal support cases"
on public.admin_internal_support_cases for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Admins can manage internal support cases" on public.admin_internal_support_cases;
create policy "Admins can manage internal support cases"
on public.admin_internal_support_cases for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

create table if not exists public.team_training_progress (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  admin_email text not null,
  role text not null check (role in ('owner', 'seller', 'cashier', 'courier', 'accountant')),
  module_key text not null,
  status text not null default 'todo' check (status in ('todo', 'done', 'locked')),
  score numeric(5, 2) not null default 0 check (score >= 0 and score <= 100),
  evidence jsonb not null default '{}'::jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, admin_email, module_key)
);

create index if not exists team_training_progress_store_role_idx
on public.team_training_progress(store_id, role, status, updated_at desc);

drop trigger if exists team_training_progress_set_updated_at on public.team_training_progress;
create trigger team_training_progress_set_updated_at
before update on public.team_training_progress
for each row
execute function public.set_updated_at();

alter table public.team_training_progress enable row level security;
grant select, insert, update, delete on public.team_training_progress to authenticated;

drop policy if exists "Admins can read team training progress" on public.team_training_progress;
create policy "Admins can read team training progress"
on public.team_training_progress for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Owners can manage team training progress" on public.team_training_progress;
create policy "Owners can manage team training progress"
on public.team_training_progress for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create or replace function public.save_admin_reliability_snapshot(snapshot_input jsonb)
returns public.admin_reliability_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(snapshot_input ->> 'store_id');
  saved_snapshot public.admin_reliability_snapshots;
  snapshot_type_input text := coalesce(nullif(snapshot_input ->> 'snapshot_type', ''), 'data_contracts');
begin
  if not public.has_admin_role(array['owner', 'seller', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  if snapshot_type_input not in (
    'data_contracts',
    'internal_support',
    'operational_replay',
    'release_gate',
    'role_change_simulation',
    'safe_debug_bundle',
    'synthetic_monitoring',
    'team_training'
  ) then
    raise exception 'invalid_admin_reliability_snapshot_type';
  end if;

  insert into public.admin_reliability_snapshots (
    id,
    store_id,
    snapshot_type,
    generated_at,
    summary,
    items,
    metadata
  )
  values (
    coalesce(
      nullif(snapshot_input ->> 'id', ''),
      'admin-reliability-' || snapshot_type_input || '-' || normalized_store_id || '-' || extract(epoch from now())::bigint
    ),
    normalized_store_id,
    snapshot_type_input,
    coalesce(nullif(snapshot_input ->> 'generated_at', '')::timestamptz, now()),
    coalesce(snapshot_input -> 'summary', '{}'::jsonb),
    coalesce(snapshot_input -> 'items', '[]'::jsonb),
    coalesce(snapshot_input -> 'metadata', '{}'::jsonb)
  )
  on conflict (id) do update
  set store_id = excluded.store_id,
      snapshot_type = excluded.snapshot_type,
      generated_at = excluded.generated_at,
      summary = excluded.summary,
      items = excluded.items,
      metadata = excluded.metadata
  returning * into saved_snapshot;

  return saved_snapshot;
end;
$$;

grant execute on function public.save_admin_reliability_snapshot(jsonb) to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_reliability_snapshots',
      'admin_internal_support_cases',
      'team_training_progress'
    ]
    loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end $$;

insert into public.schema_migrations (version, name, source)
values ('047', 'admin_reliability_training', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
