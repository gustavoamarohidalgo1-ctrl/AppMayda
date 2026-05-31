-- Admin governance layer for versioned configuration, change risk,
-- operational debt, major incidents, evidence requirements, release quality,
-- critical dependencies and evidence retention.

create table if not exists public.admin_governance_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  snapshot_type text not null check (snapshot_type in (
    'change_risk',
    'config_governance',
    'critical_dependencies',
    'evidence_engine',
    'evidence_retention',
    'major_incident_book',
    'operational_debt',
    'release_quality'
  )),
  generated_at timestamptz not null default now(),
  summary jsonb not null default '{}'::jsonb,
  items jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_governance_snapshots_store_type_generated_idx
on public.admin_governance_snapshots(store_id, snapshot_type, generated_at desc);

alter table public.admin_governance_snapshots enable row level security;
grant select, insert, update, delete on public.admin_governance_snapshots to authenticated;

drop policy if exists "Admins can read governance snapshots" on public.admin_governance_snapshots;
create policy "Admins can read governance snapshots"
on public.admin_governance_snapshots for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage governance snapshots" on public.admin_governance_snapshots;
create policy "Managers can manage governance snapshots"
on public.admin_governance_snapshots for all
to authenticated
using (public.has_admin_role(array['owner', 'accountant']))
with check (public.has_admin_role(array['owner', 'accountant']));

create table if not exists public.admin_config_change_records (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  area text not null check (area in ('business_hours', 'cash', 'feature_flags', 'permissions', 'pricing', 'sla', 'stock')),
  config_key text not null,
  previous_value jsonb not null default 'null'::jsonb,
  next_value jsonb not null default 'null'::jsonb,
  status text not null default 'pending_owner' check (status in ('approved', 'pending_owner', 'rejected', 'rolled_back')),
  reason text not null default '',
  requested_by text not null default '',
  approved_by text,
  approved_at timestamptz,
  rollback_of_id text references public.admin_config_change_records(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_config_change_records_store_status_idx
on public.admin_config_change_records(store_id, status, area, created_at desc);

drop trigger if exists admin_config_change_records_set_updated_at on public.admin_config_change_records;
create trigger admin_config_change_records_set_updated_at
before update on public.admin_config_change_records
for each row
execute function public.set_updated_at();

alter table public.admin_config_change_records enable row level security;
grant select, insert, update, delete on public.admin_config_change_records to authenticated;

drop policy if exists "Admins can read config change records" on public.admin_config_change_records;
create policy "Admins can read config change records"
on public.admin_config_change_records for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Owners can manage config change records" on public.admin_config_change_records;
create policy "Owners can manage config change records"
on public.admin_config_change_records for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create table if not exists public.major_incident_records (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  kind text not null check (kind in ('app_outage', 'cash_gap', 'fake_payment', 'major_delivery', 'stock_loss')),
  severity text not null default 'high' check (severity in ('critical', 'high', 'medium', 'low')),
  status text not null default 'open' check (status in ('closed', 'open', 'preventing', 'review')),
  title text not null,
  root_cause text not null default '',
  financial_impact numeric(12, 2) not null default 0 check (financial_impact >= 0),
  action_taken text not null default '',
  corrective_action text not null default '',
  prevention text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists major_incident_records_store_status_idx
on public.major_incident_records(store_id, status, severity, created_at desc);

drop trigger if exists major_incident_records_set_updated_at on public.major_incident_records;
create trigger major_incident_records_set_updated_at
before update on public.major_incident_records
for each row
execute function public.set_updated_at();

alter table public.major_incident_records enable row level security;
grant select, insert, update, delete on public.major_incident_records to authenticated;

drop policy if exists "Admins can read major incident records" on public.major_incident_records;
create policy "Admins can read major incident records"
on public.major_incident_records for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage major incident records" on public.major_incident_records;
create policy "Managers can manage major incident records"
on public.major_incident_records for all
to authenticated
using (public.has_admin_role(array['owner', 'accountant']))
with check (public.has_admin_role(array['owner', 'accountant']));

create table if not exists public.evidence_retention_policies (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  policy jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists evidence_retention_policies_store_active_idx
on public.evidence_retention_policies(store_id, active, updated_at desc);

drop trigger if exists evidence_retention_policies_set_updated_at on public.evidence_retention_policies;
create trigger evidence_retention_policies_set_updated_at
before update on public.evidence_retention_policies
for each row
execute function public.set_updated_at();

alter table public.evidence_retention_policies enable row level security;
grant select, insert, update, delete on public.evidence_retention_policies to authenticated;

drop policy if exists "Admins can read evidence retention policies" on public.evidence_retention_policies;
create policy "Admins can read evidence retention policies"
on public.evidence_retention_policies for select
to authenticated
using (public.has_admin_role(array['owner', 'accountant']));

drop policy if exists "Owners can manage evidence retention policies" on public.evidence_retention_policies;
create policy "Owners can manage evidence retention policies"
on public.evidence_retention_policies for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create or replace function public.save_admin_governance_snapshot(snapshot_input jsonb)
returns public.admin_governance_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(snapshot_input ->> 'store_id');
  saved_snapshot public.admin_governance_snapshots;
  snapshot_type_input text := coalesce(nullif(snapshot_input ->> 'snapshot_type', ''), 'config_governance');
begin
  if not public.has_admin_role(array['owner', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  if snapshot_type_input not in (
    'change_risk',
    'config_governance',
    'critical_dependencies',
    'evidence_engine',
    'evidence_retention',
    'major_incident_book',
    'operational_debt',
    'release_quality'
  ) then
    raise exception 'invalid_admin_governance_snapshot_type';
  end if;

  insert into public.admin_governance_snapshots (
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
      'admin-governance-' || snapshot_type_input || '-' || normalized_store_id || '-' || extract(epoch from now())::bigint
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

grant execute on function public.save_admin_governance_snapshot(jsonb) to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_governance_snapshots',
      'admin_config_change_records',
      'major_incident_records',
      'evidence_retention_policies'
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
values ('048', 'admin_governance_controls', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
