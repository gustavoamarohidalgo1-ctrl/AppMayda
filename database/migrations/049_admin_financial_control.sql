-- Admin financial control layer for inventory ledger, inventory valuation,
-- cost centers, product profitability, projected cash, goals/bonuses,
-- emergency mode and duplicate control.

create table if not exists public.admin_financial_control_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  snapshot_type text not null check (snapshot_type in (
    'cost_center',
    'duplicate_control',
    'emergency_mode',
    'goals_bonus',
    'inventory_ledger',
    'inventory_valuation',
    'product_profitability',
    'projected_cash_control'
  )),
  generated_at timestamptz not null default now(),
  summary jsonb not null default '{}'::jsonb,
  lines jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_financial_control_snapshots_store_type_generated_idx
on public.admin_financial_control_snapshots(store_id, snapshot_type, generated_at desc);

alter table public.admin_financial_control_snapshots enable row level security;
grant select, insert, update, delete on public.admin_financial_control_snapshots to authenticated;

drop policy if exists "Admins can read financial control snapshots" on public.admin_financial_control_snapshots;
create policy "Admins can read financial control snapshots"
on public.admin_financial_control_snapshots for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage financial control snapshots" on public.admin_financial_control_snapshots;
create policy "Managers can manage financial control snapshots"
on public.admin_financial_control_snapshots for all
to authenticated
using (public.has_admin_role(array['owner', 'accountant']))
with check (public.has_admin_role(array['owner', 'accountant']));

create table if not exists public.inventory_ledger_entries (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  product_id text references public.products(id) on delete set null,
  product_name text not null default '',
  movement_type text not null check (movement_type in ('adjustment', 'count', 'purchase', 'return', 'sale', 'shrinkage', 'transfer')),
  quantity numeric(12, 3) not null default 0,
  unit_cost numeric(12, 4) not null default 0 check (unit_cost >= 0),
  value_delta numeric(12, 2) not null default 0,
  running_stock numeric(12, 3) not null default 0,
  reference_type text check (reference_type in ('cash_close', 'count', 'manual', 'order', 'purchase', 'return', 'transfer')),
  reference_id text,
  actor_email text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists inventory_ledger_entries_store_product_created_idx
on public.inventory_ledger_entries(store_id, product_id, created_at desc);

create index if not exists inventory_ledger_entries_store_type_created_idx
on public.inventory_ledger_entries(store_id, movement_type, created_at desc);

alter table public.inventory_ledger_entries enable row level security;
grant select, insert, update, delete on public.inventory_ledger_entries to authenticated;

drop policy if exists "Admins can read inventory ledger entries" on public.inventory_ledger_entries;
create policy "Admins can read inventory ledger entries"
on public.inventory_ledger_entries for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage inventory ledger entries" on public.inventory_ledger_entries;
create policy "Managers can manage inventory ledger entries"
on public.inventory_ledger_entries for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'accountant']));

create table if not exists public.cost_center_entries (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  dimension text not null check (dimension in ('campaign', 'category', 'channel', 'delivery', 'provider', 'seller', 'store')),
  label text not null,
  source text not null check (source in ('claim', 'delivery', 'expense', 'order', 'promotion', 'purchase')),
  amount numeric(12, 2) not null default 0,
  business_date date not null default current_date,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists cost_center_entries_store_dimension_date_idx
on public.cost_center_entries(store_id, dimension, business_date desc);

alter table public.cost_center_entries enable row level security;
grant select, insert, update, delete on public.cost_center_entries to authenticated;

drop policy if exists "Managers can read cost center entries" on public.cost_center_entries;
create policy "Managers can read cost center entries"
on public.cost_center_entries for select
to authenticated
using (public.has_admin_role(array['owner', 'accountant']));

drop policy if exists "Managers can manage cost center entries" on public.cost_center_entries;
create policy "Managers can manage cost center entries"
on public.cost_center_entries for all
to authenticated
using (public.has_admin_role(array['owner', 'accountant']))
with check (public.has_admin_role(array['owner', 'accountant']));

create table if not exists public.team_goal_periods (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  owner_id text not null,
  owner_label text not null,
  metric text not null check (metric in ('claims', 'margin', 'payment_reconciliation', 'punctuality', 'sales', 'stock_accuracy')),
  period_start date not null,
  period_end date not null,
  target_value numeric(12, 2) not null default 0,
  actual_value numeric(12, 2) not null default 0,
  bonus_amount numeric(12, 2) not null default 0 check (bonus_amount >= 0),
  status text not null default 'active' check (status in ('active', 'achieved', 'missed', 'paid')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists team_goal_periods_store_metric_period_idx
on public.team_goal_periods(store_id, metric, period_start desc, period_end desc);

drop trigger if exists team_goal_periods_set_updated_at on public.team_goal_periods;
create trigger team_goal_periods_set_updated_at
before update on public.team_goal_periods
for each row
execute function public.set_updated_at();

alter table public.team_goal_periods enable row level security;
grant select, insert, update, delete on public.team_goal_periods to authenticated;

drop policy if exists "Admins can read team goal periods" on public.team_goal_periods;
create policy "Admins can read team goal periods"
on public.team_goal_periods for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Owners can manage team goal periods" on public.team_goal_periods;
create policy "Owners can manage team goal periods"
on public.team_goal_periods for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create table if not exists public.duplicate_review_cases (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  entity_type text not null check (entity_type in ('customer', 'order', 'payment', 'product', 'proof')),
  primary_id text not null,
  secondary_id text not null,
  score numeric(5, 3) not null default 0 check (score >= 0 and score <= 1),
  suggested_action text not null check (suggested_action in ('block', 'merge', 'review')),
  status text not null default 'open' check (status in ('discarded', 'merged', 'open', 'resolved')),
  detail text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, entity_type, primary_id, secondary_id)
);

create index if not exists duplicate_review_cases_store_status_score_idx
on public.duplicate_review_cases(store_id, status, score desc);

drop trigger if exists duplicate_review_cases_set_updated_at on public.duplicate_review_cases;
create trigger duplicate_review_cases_set_updated_at
before update on public.duplicate_review_cases
for each row
execute function public.set_updated_at();

alter table public.duplicate_review_cases enable row level security;
grant select, insert, update, delete on public.duplicate_review_cases to authenticated;

drop policy if exists "Admins can read duplicate review cases" on public.duplicate_review_cases;
create policy "Admins can read duplicate review cases"
on public.duplicate_review_cases for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage duplicate review cases" on public.duplicate_review_cases;
create policy "Managers can manage duplicate review cases"
on public.duplicate_review_cases for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'accountant']));

create or replace function public.save_admin_financial_control_snapshot(snapshot_input jsonb)
returns public.admin_financial_control_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(snapshot_input ->> 'store_id');
  saved_snapshot public.admin_financial_control_snapshots;
  snapshot_type_input text := coalesce(nullif(snapshot_input ->> 'snapshot_type', ''), 'inventory_ledger');
begin
  if not public.has_admin_role(array['owner', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  if snapshot_type_input not in (
    'cost_center',
    'duplicate_control',
    'emergency_mode',
    'goals_bonus',
    'inventory_ledger',
    'inventory_valuation',
    'product_profitability',
    'projected_cash_control'
  ) then
    raise exception 'invalid_admin_financial_control_snapshot_type';
  end if;

  insert into public.admin_financial_control_snapshots (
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
      'admin-financial-control-' || snapshot_type_input || '-' || normalized_store_id || '-' || extract(epoch from now())::bigint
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

grant execute on function public.save_admin_financial_control_snapshot(jsonb) to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_financial_control_snapshots',
      'inventory_ledger_entries',
      'cost_center_entries',
      'team_goal_periods',
      'duplicate_review_cases'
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
values ('049', 'admin_financial_control', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
