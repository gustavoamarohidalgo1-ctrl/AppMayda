-- Growth intelligence persistence for smart promotions, demand forecast,
-- shrinkage/loss control, owner decisions, simulations and daily health score.

create table if not exists public.promotion_intelligence_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  generated_at timestamptz not null default now(),
  blocks_promotion_changes boolean not null default false,
  summary jsonb not null default '{}'::jsonb,
  signals jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists promotion_intelligence_snapshots_store_generated_idx
on public.promotion_intelligence_snapshots(store_id, generated_at desc);

alter table public.promotion_intelligence_snapshots enable row level security;
grant select, insert, update, delete on public.promotion_intelligence_snapshots to authenticated;

drop policy if exists "Admins can read promotion intelligence snapshots" on public.promotion_intelligence_snapshots;
create policy "Admins can read promotion intelligence snapshots"
on public.promotion_intelligence_snapshots for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage promotion intelligence snapshots" on public.promotion_intelligence_snapshots;
create policy "Managers can manage promotion intelligence snapshots"
on public.promotion_intelligence_snapshots for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'accountant']));

create table if not exists public.demand_forecast_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  generated_at timestamptz not null default now(),
  forecast_days integer not null default 7 check (forecast_days between 1 and 45),
  weather_signal text not null default 'normal' check (weather_signal in ('calor', 'lluvia', 'normal')),
  calendar_events jsonb not null default '[]'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  lines jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists demand_forecast_snapshots_store_generated_idx
on public.demand_forecast_snapshots(store_id, generated_at desc);

alter table public.demand_forecast_snapshots enable row level security;
grant select, insert, update, delete on public.demand_forecast_snapshots to authenticated;

drop policy if exists "Admins can read demand forecast snapshots" on public.demand_forecast_snapshots;
create policy "Admins can read demand forecast snapshots"
on public.demand_forecast_snapshots for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage demand forecast snapshots" on public.demand_forecast_snapshots;
create policy "Managers can manage demand forecast snapshots"
on public.demand_forecast_snapshots for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'accountant']));

create table if not exists public.loss_shrinkage_cases (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  source_id text not null default '',
  loss_type text not null check (loss_type in (
    'breakage',
    'cash_difference',
    'excessive_discount',
    'expiration',
    'internal_theft_risk',
    'preparation_error',
    'refund_return',
    'stockout'
  )),
  title text not null,
  root_cause text not null default '',
  responsible text not null default '',
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  evidence text not null default '',
  action text not null default '',
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved', 'ignored')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists loss_shrinkage_cases_store_status_idx
on public.loss_shrinkage_cases(store_id, status, loss_type, updated_at desc);

drop trigger if exists loss_shrinkage_cases_set_updated_at on public.loss_shrinkage_cases;
create trigger loss_shrinkage_cases_set_updated_at
before update on public.loss_shrinkage_cases
for each row
execute function public.set_updated_at();

alter table public.loss_shrinkage_cases enable row level security;
grant select, insert, update, delete on public.loss_shrinkage_cases to authenticated;

drop policy if exists "Admins can read loss shrinkage cases" on public.loss_shrinkage_cases;
create policy "Admins can read loss shrinkage cases"
on public.loss_shrinkage_cases for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Operators can manage loss shrinkage cases" on public.loss_shrinkage_cases;
create policy "Operators can manage loss shrinkage cases"
on public.loss_shrinkage_cases for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

create table if not exists public.owner_decision_records (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  decision_type text not null check (decision_type in (
    'backup_restore',
    'cash_difference',
    'exception',
    'large_purchase',
    'price_change',
    'promotion_approval',
    'role_change',
    'stock_adjustment'
  )),
  entity_id text not null default '',
  title text not null,
  reason text not null default '',
  expected_impact text not null default '',
  financial_impact numeric(12, 2) not null default 0,
  responsible text not null default '',
  outcome_status text not null default 'pending' check (outcome_status in ('negative', 'pending', 'successful', 'watching')),
  outcome_detail text not null default '',
  decided_at timestamptz not null default now(),
  reviewed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists owner_decision_records_store_decided_idx
on public.owner_decision_records(store_id, decided_at desc);

create index if not exists owner_decision_records_type_status_idx
on public.owner_decision_records(decision_type, outcome_status, decided_at desc);

drop trigger if exists owner_decision_records_set_updated_at on public.owner_decision_records;
create trigger owner_decision_records_set_updated_at
before update on public.owner_decision_records
for each row
execute function public.set_updated_at();

alter table public.owner_decision_records enable row level security;
grant select, insert, update, delete on public.owner_decision_records to authenticated;

drop policy if exists "Owners can read owner decision records" on public.owner_decision_records;
create policy "Owners can read owner decision records"
on public.owner_decision_records for select
to authenticated
using (public.has_admin_role(array['owner', 'accountant']));

drop policy if exists "Owners can manage owner decision records" on public.owner_decision_records;
create policy "Owners can manage owner decision records"
on public.owner_decision_records for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create table if not exists public.operational_simulation_runs (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  scenario_type text not null check (scenario_type in (
    'cash_close_difference',
    'mixed',
    'price_change',
    'promotion_discount',
    'purchase_order',
    'store_transfer'
  )),
  title text not null,
  input jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  risk text not null default 'green' check (risk in ('green', 'red', 'yellow')),
  generated_by text,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists operational_simulation_runs_store_generated_idx
on public.operational_simulation_runs(store_id, generated_at desc);

alter table public.operational_simulation_runs enable row level security;
grant select, insert, update, delete on public.operational_simulation_runs to authenticated;

drop policy if exists "Admins can read operational simulation runs" on public.operational_simulation_runs;
create policy "Admins can read operational simulation runs"
on public.operational_simulation_runs for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage operational simulation runs" on public.operational_simulation_runs;
create policy "Managers can manage operational simulation runs"
on public.operational_simulation_runs for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'accountant']));

create table if not exists public.business_health_score_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  business_date date not null default current_date,
  generated_at timestamptz not null default now(),
  score integer not null check (score between 0 and 100),
  tone text not null check (tone in ('green', 'red', 'yellow')),
  headline text not null default '',
  summary jsonb not null default '{}'::jsonb,
  signals jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (store_id, business_date)
);

create index if not exists business_health_score_snapshots_store_date_idx
on public.business_health_score_snapshots(store_id, business_date desc, generated_at desc);

alter table public.business_health_score_snapshots enable row level security;
grant select, insert, update, delete on public.business_health_score_snapshots to authenticated;

drop policy if exists "Admins can read business health score snapshots" on public.business_health_score_snapshots;
create policy "Admins can read business health score snapshots"
on public.business_health_score_snapshots for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Managers can manage business health score snapshots" on public.business_health_score_snapshots;
create policy "Managers can manage business health score snapshots"
on public.business_health_score_snapshots for all
to authenticated
using (public.has_admin_role(array['owner', 'accountant']))
with check (public.has_admin_role(array['owner', 'accountant']));

create or replace function public.save_promotion_intelligence_snapshot(snapshot_input jsonb)
returns public.promotion_intelligence_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_snapshot public.promotion_intelligence_snapshots;
  normalized_store_id text := public.normalize_store_id(snapshot_input ->> 'store_id');
begin
  if not public.has_admin_role(array['owner', 'seller', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.promotion_intelligence_snapshots (
    id,
    store_id,
    generated_at,
    blocks_promotion_changes,
    summary,
    signals
  )
  values (
    coalesce(nullif(snapshot_input ->> 'id', ''), 'promo-intel-' || normalized_store_id || '-' || extract(epoch from now())::bigint),
    normalized_store_id,
    coalesce(nullif(snapshot_input ->> 'generated_at', '')::timestamptz, now()),
    coalesce((snapshot_input ->> 'blocks_promotion_changes')::boolean, false),
    coalesce(snapshot_input -> 'summary', '{}'::jsonb),
    coalesce(snapshot_input -> 'signals', '[]'::jsonb)
  )
  on conflict (id) do update
  set generated_at = excluded.generated_at,
      blocks_promotion_changes = excluded.blocks_promotion_changes,
      summary = excluded.summary,
      signals = excluded.signals
  returning * into saved_snapshot;

  return saved_snapshot;
end;
$$;

grant execute on function public.save_promotion_intelligence_snapshot(jsonb) to authenticated;

create or replace function public.save_demand_forecast_snapshot(snapshot_input jsonb)
returns public.demand_forecast_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_snapshot public.demand_forecast_snapshots;
  normalized_store_id text := public.normalize_store_id(snapshot_input ->> 'store_id');
begin
  if not public.has_admin_role(array['owner', 'seller', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.demand_forecast_snapshots (
    id,
    store_id,
    generated_at,
    forecast_days,
    weather_signal,
    calendar_events,
    summary,
    lines
  )
  values (
    coalesce(nullif(snapshot_input ->> 'id', ''), 'demand-forecast-' || normalized_store_id || '-' || extract(epoch from now())::bigint),
    normalized_store_id,
    coalesce(nullif(snapshot_input ->> 'generated_at', '')::timestamptz, now()),
    coalesce(nullif(snapshot_input ->> 'forecast_days', '')::integer, 7),
    coalesce(nullif(snapshot_input ->> 'weather_signal', ''), 'normal'),
    coalesce(snapshot_input -> 'calendar_events', '[]'::jsonb),
    coalesce(snapshot_input -> 'summary', '{}'::jsonb),
    coalesce(snapshot_input -> 'lines', '[]'::jsonb)
  )
  on conflict (id) do update
  set generated_at = excluded.generated_at,
      forecast_days = excluded.forecast_days,
      weather_signal = excluded.weather_signal,
      calendar_events = excluded.calendar_events,
      summary = excluded.summary,
      lines = excluded.lines
  returning * into saved_snapshot;

  return saved_snapshot;
end;
$$;

grant execute on function public.save_demand_forecast_snapshot(jsonb) to authenticated;

create or replace function public.upsert_loss_shrinkage_case(case_input jsonb)
returns public.loss_shrinkage_cases
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_case public.loss_shrinkage_cases;
  normalized_store_id text := public.normalize_store_id(case_input ->> 'store_id');
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.loss_shrinkage_cases (
    id,
    store_id,
    source_id,
    loss_type,
    title,
    root_cause,
    responsible,
    amount,
    evidence,
    action,
    status,
    metadata,
    created_at,
    updated_at
  )
  values (
    coalesce(nullif(case_input ->> 'id', ''), 'loss-case-' || normalized_store_id || '-' || extract(epoch from now())::bigint),
    normalized_store_id,
    coalesce(case_input ->> 'source_id', ''),
    coalesce(nullif(case_input ->> 'loss_type', ''), 'cash_difference'),
    coalesce(nullif(case_input ->> 'title', ''), 'Caso de merma'),
    coalesce(case_input ->> 'root_cause', ''),
    coalesce(case_input ->> 'responsible', ''),
    coalesce(nullif(case_input ->> 'amount', '')::numeric, 0),
    coalesce(case_input ->> 'evidence', ''),
    coalesce(case_input ->> 'action', ''),
    coalesce(nullif(case_input ->> 'status', ''), 'open'),
    coalesce(case_input -> 'metadata', '{}'::jsonb),
    coalesce(nullif(case_input ->> 'created_at', '')::timestamptz, now()),
    coalesce(nullif(case_input ->> 'updated_at', '')::timestamptz, now())
  )
  on conflict (id) do update
  set source_id = excluded.source_id,
      loss_type = excluded.loss_type,
      title = excluded.title,
      root_cause = excluded.root_cause,
      responsible = excluded.responsible,
      amount = excluded.amount,
      evidence = excluded.evidence,
      action = excluded.action,
      status = excluded.status,
      metadata = excluded.metadata
  returning * into saved_case;

  return saved_case;
end;
$$;

grant execute on function public.upsert_loss_shrinkage_case(jsonb) to authenticated;

create or replace function public.record_owner_decision_record(decision_input jsonb)
returns public.owner_decision_records
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_record public.owner_decision_records;
  normalized_store_id text := public.normalize_store_id(decision_input ->> 'store_id');
begin
  if not public.has_admin_role(array['owner']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.owner_decision_records (
    id,
    store_id,
    decision_type,
    entity_id,
    title,
    reason,
    expected_impact,
    financial_impact,
    responsible,
    outcome_status,
    outcome_detail,
    decided_at,
    reviewed_at,
    metadata
  )
  values (
    coalesce(nullif(decision_input ->> 'id', ''), 'owner-decision-' || normalized_store_id || '-' || extract(epoch from now())::bigint),
    normalized_store_id,
    coalesce(nullif(decision_input ->> 'decision_type', ''), 'exception'),
    coalesce(decision_input ->> 'entity_id', ''),
    coalesce(nullif(decision_input ->> 'title', ''), 'Decision del dueño'),
    coalesce(decision_input ->> 'reason', ''),
    coalesce(decision_input ->> 'expected_impact', ''),
    coalesce(nullif(decision_input ->> 'financial_impact', '')::numeric, 0),
    coalesce(decision_input ->> 'responsible', ''),
    coalesce(nullif(decision_input ->> 'outcome_status', ''), 'pending'),
    coalesce(decision_input ->> 'outcome_detail', ''),
    coalesce(nullif(decision_input ->> 'decided_at', '')::timestamptz, now()),
    nullif(decision_input ->> 'reviewed_at', '')::timestamptz,
    coalesce(decision_input -> 'metadata', '{}'::jsonb)
  )
  on conflict (id) do update
  set decision_type = excluded.decision_type,
      entity_id = excluded.entity_id,
      title = excluded.title,
      reason = excluded.reason,
      expected_impact = excluded.expected_impact,
      financial_impact = excluded.financial_impact,
      responsible = excluded.responsible,
      outcome_status = excluded.outcome_status,
      outcome_detail = excluded.outcome_detail,
      decided_at = excluded.decided_at,
      reviewed_at = excluded.reviewed_at,
      metadata = excluded.metadata
  returning * into saved_record;

  return saved_record;
end;
$$;

grant execute on function public.record_owner_decision_record(jsonb) to authenticated;

create or replace function public.save_operational_simulation_run(run_input jsonb)
returns public.operational_simulation_runs
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_run public.operational_simulation_runs;
  normalized_store_id text := public.normalize_store_id(run_input ->> 'store_id');
begin
  if not public.has_admin_role(array['owner', 'seller', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.operational_simulation_runs (
    id,
    store_id,
    scenario_type,
    title,
    input,
    result,
    risk,
    generated_by,
    generated_at
  )
  values (
    coalesce(nullif(run_input ->> 'id', ''), 'operational-simulation-' || normalized_store_id || '-' || extract(epoch from now())::bigint),
    normalized_store_id,
    coalesce(nullif(run_input ->> 'scenario_type', ''), 'mixed'),
    coalesce(nullif(run_input ->> 'title', ''), 'Simulador operativo'),
    coalesce(run_input -> 'input', '{}'::jsonb),
    coalesce(run_input -> 'result', '{}'::jsonb),
    coalesce(nullif(run_input ->> 'risk', ''), 'green'),
    nullif(run_input ->> 'generated_by', ''),
    coalesce(nullif(run_input ->> 'generated_at', '')::timestamptz, now())
  )
  on conflict (id) do update
  set scenario_type = excluded.scenario_type,
      title = excluded.title,
      input = excluded.input,
      result = excluded.result,
      risk = excluded.risk,
      generated_by = excluded.generated_by,
      generated_at = excluded.generated_at
  returning * into saved_run;

  return saved_run;
end;
$$;

grant execute on function public.save_operational_simulation_run(jsonb) to authenticated;

create or replace function public.save_business_health_score_snapshot(snapshot_input jsonb)
returns public.business_health_score_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_snapshot public.business_health_score_snapshots;
  normalized_store_id text := public.normalize_store_id(snapshot_input ->> 'store_id');
begin
  if not public.has_admin_role(array['owner', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.business_health_score_snapshots (
    id,
    store_id,
    business_date,
    generated_at,
    score,
    tone,
    headline,
    summary,
    signals
  )
  values (
    coalesce(nullif(snapshot_input ->> 'id', ''), 'business-health-' || normalized_store_id || '-' || coalesce(nullif(snapshot_input ->> 'business_date', ''), current_date::text)),
    normalized_store_id,
    coalesce(nullif(snapshot_input ->> 'business_date', '')::date, current_date),
    coalesce(nullif(snapshot_input ->> 'generated_at', '')::timestamptz, now()),
    coalesce(nullif(snapshot_input ->> 'score', '')::integer, 0),
    coalesce(nullif(snapshot_input ->> 'tone', ''), 'red'),
    coalesce(snapshot_input ->> 'headline', ''),
    coalesce(snapshot_input -> 'summary', '{}'::jsonb),
    coalesce(snapshot_input -> 'signals', '[]'::jsonb)
  )
  on conflict (store_id, business_date) do update
  set business_date = excluded.business_date,
      generated_at = excluded.generated_at,
      score = excluded.score,
      tone = excluded.tone,
      headline = excluded.headline,
      summary = excluded.summary,
      signals = excluded.signals
  returning * into saved_snapshot;

  return saved_snapshot;
end;
$$;

grant execute on function public.save_business_health_score_snapshot(jsonb) to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'business_health_score_snapshots',
      'demand_forecast_snapshots',
      'loss_shrinkage_cases',
      'operational_simulation_runs',
      'owner_decision_records',
      'promotion_intelligence_snapshots'
    ]
    loop
      if to_regclass(format('public.%I', table_name)) is not null
         and not exists (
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
values ('044', 'admin_growth_intelligence_snapshots', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
