-- Admin optimization snapshots for dynamic pricing, A/B experiments,
-- order risk, delivery routes, supplier 360, catalog quality, customer risk
-- and weekly operating budgets.

create table if not exists public.admin_optimization_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  snapshot_type text not null check (snapshot_type in (
    'catalog_quality',
    'courier_route_plan',
    'customer_risk',
    'dynamic_pricing',
    'order_risk_score',
    'promotion_experiment',
    'supplier_360',
    'weekly_operating_budget'
  )),
  generated_at timestamptz not null default now(),
  summary jsonb not null default '{}'::jsonb,
  lines jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_optimization_snapshots_store_type_generated_idx
on public.admin_optimization_snapshots(store_id, snapshot_type, generated_at desc);

create index if not exists admin_optimization_snapshots_generated_idx
on public.admin_optimization_snapshots(generated_at desc);

alter table public.admin_optimization_snapshots enable row level security;
grant select, insert, update, delete on public.admin_optimization_snapshots to authenticated;

drop policy if exists "Admins can read optimization snapshots" on public.admin_optimization_snapshots;
create policy "Admins can read optimization snapshots"
on public.admin_optimization_snapshots for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage optimization snapshots" on public.admin_optimization_snapshots;
create policy "Managers can manage optimization snapshots"
on public.admin_optimization_snapshots for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'accountant']));

create or replace function public.save_admin_optimization_snapshot(snapshot_input jsonb)
returns public.admin_optimization_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(snapshot_input ->> 'store_id');
  saved_snapshot public.admin_optimization_snapshots;
  snapshot_type_input text := coalesce(nullif(snapshot_input ->> 'snapshot_type', ''), 'dynamic_pricing');
begin
  if not public.has_admin_role(array['owner', 'seller', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.admin_optimization_snapshots (
    id,
    store_id,
    snapshot_type,
    generated_at,
    summary,
    lines,
    metadata
  )
  values (
    coalesce(
      nullif(snapshot_input ->> 'id', ''),
      'admin-optimization-' || snapshot_type_input || '-' || normalized_store_id || '-' || extract(epoch from now())::bigint
    ),
    normalized_store_id,
    snapshot_type_input,
    coalesce(nullif(snapshot_input ->> 'generated_at', '')::timestamptz, now()),
    coalesce(snapshot_input -> 'summary', '{}'::jsonb),
    coalesce(snapshot_input -> 'lines', '[]'::jsonb),
    coalesce(snapshot_input -> 'metadata', '{}'::jsonb)
  )
  on conflict (id) do update
  set store_id = excluded.store_id,
      snapshot_type = excluded.snapshot_type,
      generated_at = excluded.generated_at,
      summary = excluded.summary,
      lines = excluded.lines,
      metadata = excluded.metadata
  returning * into saved_snapshot;

  return saved_snapshot;
end;
$$;

grant execute on function public.save_admin_optimization_snapshot(jsonb) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'admin_optimization_snapshots'
     ) then
    alter publication supabase_realtime add table public.admin_optimization_snapshots;
  end if;
end $$;

insert into public.schema_migrations (version, name, source)
values ('045', 'admin_optimization_snapshots', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
