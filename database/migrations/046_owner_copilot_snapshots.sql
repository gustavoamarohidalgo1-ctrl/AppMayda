-- Owner copilot persistence for daily decisions, cash priority, predictive
-- alerts, guided close, pending decisions, compliance, store risk and
-- auto-replenishment drafts.

create table if not exists public.owner_copilot_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  snapshot_type text not null check (snapshot_type in (
    'auto_replenishment',
    'cash_priority',
    'compliance_control',
    'guided_day_close',
    'owner_copilot',
    'pending_decisions',
    'predictive_alerts',
    'store_risk_map'
  )),
  generated_at timestamptz not null default now(),
  summary jsonb not null default '{}'::jsonb,
  items jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists owner_copilot_snapshots_store_type_generated_idx
on public.owner_copilot_snapshots(store_id, snapshot_type, generated_at desc);

create index if not exists owner_copilot_snapshots_generated_idx
on public.owner_copilot_snapshots(generated_at desc);

alter table public.owner_copilot_snapshots enable row level security;
grant select, insert, update, delete on public.owner_copilot_snapshots to authenticated;

drop policy if exists "Admins can read owner copilot snapshots" on public.owner_copilot_snapshots;
create policy "Admins can read owner copilot snapshots"
on public.owner_copilot_snapshots for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Owners can manage owner copilot snapshots" on public.owner_copilot_snapshots;
create policy "Owners can manage owner copilot snapshots"
on public.owner_copilot_snapshots for all
to authenticated
using (public.has_admin_role(array['owner', 'accountant']))
with check (public.has_admin_role(array['owner', 'accountant']));

create or replace function public.save_owner_copilot_snapshot(snapshot_input jsonb)
returns public.owner_copilot_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(snapshot_input ->> 'store_id');
  saved_snapshot public.owner_copilot_snapshots;
  snapshot_type_input text := coalesce(nullif(snapshot_input ->> 'snapshot_type', ''), 'owner_copilot');
begin
  if not public.has_admin_role(array['owner', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  if snapshot_type_input not in (
    'auto_replenishment',
    'cash_priority',
    'compliance_control',
    'guided_day_close',
    'owner_copilot',
    'pending_decisions',
    'predictive_alerts',
    'store_risk_map'
  ) then
    raise exception 'invalid_owner_copilot_snapshot_type';
  end if;

  insert into public.owner_copilot_snapshots (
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
      'owner-copilot-' || snapshot_type_input || '-' || normalized_store_id || '-' || extract(epoch from now())::bigint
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

grant execute on function public.save_owner_copilot_snapshot(jsonb) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'owner_copilot_snapshots'
     ) then
    alter publication supabase_realtime add table public.owner_copilot_snapshots;
  end if;
end $$;

insert into public.schema_migrations (version, name, source)
values ('046', 'owner_copilot_snapshots', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
