-- Configurable operational rules, catalog price/version history, formal
-- picking workflow events, bank/Yape/Plin reconciliation imports, purchase
-- recommendation snapshots and customer profitability snapshots.

create table if not exists public.admin_operational_rules (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  name text not null,
  enabled boolean not null default true,
  condition jsonb not null default '{}'::jsonb,
  action_type text not null check (action_type in ('create_alert', 'request_approval', 'suggest_purchase')),
  severity text not null default 'medium' check (severity in ('critical', 'high', 'medium', 'low')),
  cooldown_minutes integer not null default 60 check (cooldown_minutes >= 0),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_operational_rules_store_enabled_idx
on public.admin_operational_rules(store_id, enabled, updated_at desc);

drop trigger if exists admin_operational_rules_set_updated_at on public.admin_operational_rules;
create trigger admin_operational_rules_set_updated_at
before update on public.admin_operational_rules
for each row
execute function public.set_updated_at();

alter table public.admin_operational_rules enable row level security;
grant select, insert, update, delete on public.admin_operational_rules to authenticated;

drop policy if exists "Admins can read operational rules" on public.admin_operational_rules;
create policy "Admins can read operational rules"
on public.admin_operational_rules for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Owners can manage operational rules" on public.admin_operational_rules;
create policy "Owners can manage operational rules"
on public.admin_operational_rules for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

insert into public.admin_operational_rules (id, name, condition, action_type, severity, cooldown_minutes, created_by)
values
  ('rule-payment-pending-30', 'Pago digital pendiente 30 min', '{"type": "payment_pending_minutes", "minutes": 30, "methods": ["Yape", "Plin"]}'::jsonb, 'create_alert', 'high', 30, 'migration'),
  ('rule-stock-below-minimum', 'Stock por debajo del minimo', '{"type": "stock_below_threshold"}'::jsonb, 'suggest_purchase', 'high', 120, 'migration'),
  ('rule-discount-margin-floor', 'Descuento bajo margen minimo', '{"type": "discount_margin_below", "minMarginRate": 0.18}'::jsonb, 'request_approval', 'critical', 240, 'migration')
on conflict (id) do nothing;

create table if not exists public.admin_operational_rule_events (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  rule_id text not null references public.admin_operational_rules(id) on delete cascade,
  entity_type text not null check (entity_type in ('order', 'product')),
  entity_id text not null,
  title text not null,
  detail text not null default '',
  action_type text not null check (action_type in ('create_alert', 'request_approval', 'suggest_purchase')),
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  metadata jsonb not null default '{}'::jsonb,
  triggered_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_operational_rule_events_store_status_idx
on public.admin_operational_rule_events(store_id, status, severity, triggered_at desc);

create index if not exists admin_operational_rule_events_entity_idx
on public.admin_operational_rule_events(entity_type, entity_id, triggered_at desc);

alter table public.admin_operational_rule_events enable row level security;
grant select, insert, update on public.admin_operational_rule_events to authenticated;

drop policy if exists "Admins can read operational rule events" on public.admin_operational_rule_events;
create policy "Admins can read operational rule events"
on public.admin_operational_rule_events for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Admins can manage operational rule events" on public.admin_operational_rule_events;
create policy "Admins can manage operational rule events"
on public.admin_operational_rule_events for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

create or replace function public.evaluate_admin_operational_rules(store_id_input text default null)
returns setof public.admin_operational_rule_events
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(store_id_input);
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.admin_operational_rule_events (
    id,
    store_id,
    rule_id,
    entity_type,
    entity_id,
    title,
    detail,
    action_type,
    severity,
    metadata
  )
  select
    'rule-event-' || rule.id || '-order-' || orders.id,
    orders.store_id,
    rule.id,
    'order',
    orders.id,
    'Pago pendiente excede regla',
    orders.customer_name || ' lleva pago digital sin verificar.',
    rule.action_type,
    rule.severity,
    jsonb_build_object('payment_method', orders.payment_method, 'payment_status', orders.payment_status, 'total', orders.total)
  from public.admin_operational_rules rule
  join public.orders orders on orders.store_id = normalized_store_id
  where rule.enabled
    and rule.store_id = normalized_store_id
    and rule.condition ->> 'type' = 'payment_pending_minutes'
    and orders.payment_method in ('Yape', 'Plin')
    and orders.payment_status <> 'verified'
    and orders.status <> 'cancelled'
    and coalesce(orders.payment_proof_submitted_at, orders.client_created_at, orders.created_at) <= now() - make_interval(mins => coalesce((rule.condition ->> 'minutes')::integer, 30))
    and not exists (
      select 1
      from public.admin_operational_rule_events previous_event
      where previous_event.rule_id = rule.id
        and previous_event.entity_id = orders.id
        and previous_event.triggered_at >= now() - make_interval(mins => rule.cooldown_minutes)
    )
  on conflict (id) do update
  set status = 'open',
      detail = excluded.detail,
      metadata = excluded.metadata,
      triggered_at = now();

  insert into public.admin_operational_rule_events (
    id,
    store_id,
    rule_id,
    entity_type,
    entity_id,
    title,
    detail,
    action_type,
    severity,
    metadata
  )
  select
    'rule-event-' || rule.id || '-product-' || products.id,
    products.store_id,
    rule.id,
    'product',
    products.id,
    'Stock bajo por regla',
    products.name || ' tiene stock ' || products.stock::text || '.',
    rule.action_type,
    rule.severity,
    jsonb_build_object('stock', products.stock, 'min_stock', products.min_stock)
  from public.admin_operational_rules rule
  join public.products products on products.store_id = normalized_store_id
  where rule.enabled
    and rule.store_id = normalized_store_id
    and rule.condition ->> 'type' = 'stock_below_threshold'
    and products.active
    and products.stock <= coalesce((rule.condition ->> 'threshold')::integer, products.min_stock, 5)
    and not exists (
      select 1
      from public.admin_operational_rule_events previous_event
      where previous_event.rule_id = rule.id
        and previous_event.entity_id = products.id
        and previous_event.triggered_at >= now() - make_interval(mins => rule.cooldown_minutes)
    )
  on conflict (id) do update
  set status = 'open',
      detail = excluded.detail,
      metadata = excluded.metadata,
      triggered_at = now();

  insert into public.admin_operational_rule_events (
    id,
    store_id,
    rule_id,
    entity_type,
    entity_id,
    title,
    detail,
    action_type,
    severity,
    metadata
  )
  select
    'rule-event-' || rule.id || '-order-' || orders.id,
    orders.store_id,
    rule.id,
    'order',
    orders.id,
    'Descuento bajo margen minimo',
    orders.id || ' tiene descuento que requiere revision de margen.',
    rule.action_type,
    rule.severity,
    jsonb_build_object('discount_amount', orders.discount_amount, 'total', orders.total, 'min_margin_rate', rule.condition ->> 'minMarginRate')
  from public.admin_operational_rules rule
  join public.orders orders on orders.store_id = normalized_store_id
  where rule.enabled
    and rule.store_id = normalized_store_id
    and rule.condition ->> 'type' = 'discount_margin_below'
    and orders.status <> 'cancelled'
    and coalesce(orders.discount_amount, 0) > 0
    and orders.total > 0
    and (orders.total - coalesce(orders.discount_amount, 0)) / orders.total < coalesce((rule.condition ->> 'minMarginRate')::numeric, 0.18)
    and not exists (
      select 1
      from public.admin_operational_rule_events previous_event
      where previous_event.rule_id = rule.id
        and previous_event.entity_id = orders.id
        and previous_event.triggered_at >= now() - make_interval(mins => rule.cooldown_minutes)
    )
  on conflict (id) do update
  set status = 'open',
      detail = excluded.detail,
      metadata = excluded.metadata,
      triggered_at = now();

  return query
  select *
  from public.admin_operational_rule_events
  where store_id = normalized_store_id
    and status = 'open'
  order by
    case severity when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,
    triggered_at desc;
end;
$$;

grant execute on function public.evaluate_admin_operational_rules(text) to authenticated;

create table if not exists public.catalog_version_events (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  product_id text not null references public.products(id) on delete cascade,
  product_name text not null,
  actor_email text not null default '',
  reason text not null default 'catalog_update',
  changed_fields jsonb not null default '[]'::jsonb,
  before_data jsonb not null default '{}'::jsonb,
  after_data jsonb not null default '{}'::jsonb,
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists catalog_version_events_product_idx
on public.catalog_version_events(product_id, valid_from desc);

create index if not exists catalog_version_events_store_idx
on public.catalog_version_events(store_id, valid_from desc);

alter table public.catalog_version_events enable row level security;
grant select, insert on public.catalog_version_events to authenticated;

drop policy if exists "Admins can read catalog versions" on public.catalog_version_events;
create policy "Admins can read catalog versions"
on public.catalog_version_events for select
to authenticated
using (public.has_admin_permission('product.read') or public.has_admin_permission('audit.read'));

drop policy if exists "Catalog managers can append catalog versions" on public.catalog_version_events;
create policy "Catalog managers can append catalog versions"
on public.catalog_version_events for insert
to authenticated
with check (public.has_admin_permission('product.basic.write') or public.has_admin_permission('product.price.write'));

create or replace function public.record_catalog_version_event(event_input jsonb)
returns public.catalog_version_events
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_event public.catalog_version_events%rowtype;
begin
  if not (public.has_admin_permission('product.basic.write') or public.has_admin_permission('product.price.write')) then
    raise exception 'insufficient_admin_permission';
  end if;

  insert into public.catalog_version_events (
    id,
    store_id,
    product_id,
    product_name,
    actor_email,
    reason,
    changed_fields,
    before_data,
    after_data,
    valid_from,
    valid_to
  )
  values (
    coalesce(nullif(event_input ->> 'id', ''), 'catalog-version-' || gen_random_uuid()::text),
    public.normalize_store_id(event_input ->> 'store_id'),
    coalesce(nullif(event_input ->> 'product_id', ''), 'unknown'),
    coalesce(nullif(event_input ->> 'product_name', ''), 'Producto'),
    coalesce(nullif(event_input ->> 'actor_email', ''), auth.jwt() ->> 'email', ''),
    coalesce(nullif(event_input ->> 'reason', ''), 'catalog_update'),
    coalesce(event_input -> 'changed_fields', '[]'::jsonb),
    coalesce(event_input -> 'before_data', '{}'::jsonb),
    coalesce(event_input -> 'after_data', '{}'::jsonb),
    coalesce(nullif(event_input ->> 'valid_from', '')::timestamptz, now()),
    nullif(event_input ->> 'valid_to', '')::timestamptz
  )
  on conflict (id) do update
  set changed_fields = excluded.changed_fields,
      before_data = excluded.before_data,
      after_data = excluded.after_data
  returning * into saved_event;

  return saved_event;
end;
$$;

grant execute on function public.record_catalog_version_event(jsonb) to authenticated;

create table if not exists public.order_picking_workflow_events (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  order_id text not null references public.orders(id) on delete cascade,
  stage text not null check (stage in ('received', 'validated', 'picked', 'packed', 'ready', 'delivered', 'blocked')),
  actor_email text not null default '',
  checklist jsonb not null default '{}'::jsonb,
  evidence_url text,
  note text not null default '',
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists order_picking_workflow_order_idx
on public.order_picking_workflow_events(order_id, created_at desc);

create index if not exists order_picking_workflow_store_stage_idx
on public.order_picking_workflow_events(store_id, stage, created_at desc);

alter table public.order_picking_workflow_events enable row level security;
grant select, insert, update on public.order_picking_workflow_events to authenticated;

drop policy if exists "Admins can read picking workflow" on public.order_picking_workflow_events;
create policy "Admins can read picking workflow"
on public.order_picking_workflow_events for select
to authenticated
using (public.has_admin_permission('orders.read'));

drop policy if exists "Order operators can manage picking workflow" on public.order_picking_workflow_events;
create policy "Order operators can manage picking workflow"
on public.order_picking_workflow_events for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'courier']))
with check (public.has_admin_role(array['owner', 'seller', 'courier']));

create table if not exists public.bank_payment_imports (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  source text not null default 'manual',
  imported_by text not null default '',
  transaction_count integer not null default 0 check (transaction_count >= 0),
  imported_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.bank_payment_transactions (
  id text primary key,
  import_id text references public.bank_payment_imports(id) on delete set null,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  method text not null check (method in ('Yape', 'Plin')),
  operation_number text,
  amount numeric(10, 2) not null check (amount >= 0),
  phone text,
  raw_description text,
  occurred_at timestamptz not null,
  imported_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists bank_payment_transactions_reference_idx
on public.bank_payment_transactions(store_id, method, lower(operation_number));

create index if not exists bank_payment_transactions_occurred_idx
on public.bank_payment_transactions(store_id, occurred_at desc);

alter table public.bank_payment_imports enable row level security;
alter table public.bank_payment_transactions enable row level security;
grant select, insert on public.bank_payment_imports to authenticated;
grant select, insert, update on public.bank_payment_transactions to authenticated;

drop policy if exists "Finance admins can read bank payment imports" on public.bank_payment_imports;
create policy "Finance admins can read bank payment imports"
on public.bank_payment_imports for select
to authenticated
using (public.has_admin_permission('cash.manage') or public.has_admin_permission('orders.payment.write'));

drop policy if exists "Finance admins can insert bank payment imports" on public.bank_payment_imports;
create policy "Finance admins can insert bank payment imports"
on public.bank_payment_imports for insert
to authenticated
with check (public.has_admin_permission('cash.manage') or public.has_admin_permission('orders.payment.write'));

drop policy if exists "Finance admins can read bank payment transactions" on public.bank_payment_transactions;
create policy "Finance admins can read bank payment transactions"
on public.bank_payment_transactions for select
to authenticated
using (public.has_admin_permission('cash.manage') or public.has_admin_permission('orders.payment.write'));

drop policy if exists "Finance admins can manage bank payment transactions" on public.bank_payment_transactions;
create policy "Finance admins can manage bank payment transactions"
on public.bank_payment_transactions for all
to authenticated
using (public.has_admin_permission('cash.manage') or public.has_admin_permission('orders.payment.write'))
with check (public.has_admin_permission('cash.manage') or public.has_admin_permission('orders.payment.write'));

create table if not exists public.bank_payment_matches (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  transaction_id text not null references public.bank_payment_transactions(id) on delete cascade,
  order_id text references public.orders(id) on delete set null,
  status text not null check (status in ('ambiguous', 'amount_mismatch', 'duplicate', 'matched', 'unmatched')),
  confidence numeric(4, 3) not null default 0 check (confidence >= 0 and confidence <= 1),
  detail text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bank_payment_matches_store_status_idx
on public.bank_payment_matches(store_id, status, updated_at desc);

drop trigger if exists bank_payment_matches_set_updated_at on public.bank_payment_matches;
create trigger bank_payment_matches_set_updated_at
before update on public.bank_payment_matches
for each row
execute function public.set_updated_at();

alter table public.bank_payment_matches enable row level security;
grant select, insert, update on public.bank_payment_matches to authenticated;

drop policy if exists "Finance admins can manage bank payment matches" on public.bank_payment_matches;
create policy "Finance admins can manage bank payment matches"
on public.bank_payment_matches for all
to authenticated
using (public.has_admin_permission('cash.manage') or public.has_admin_permission('orders.payment.write'))
with check (public.has_admin_permission('cash.manage') or public.has_admin_permission('orders.payment.write'));

create or replace function public.match_bank_payment_transactions(store_id_input text default null)
returns setof public.bank_payment_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(store_id_input);
begin
  if not (public.has_admin_permission('cash.manage') or public.has_admin_permission('orders.payment.write')) then
    raise exception 'insufficient_admin_permission';
  end if;

  insert into public.bank_payment_matches (id, store_id, transaction_id, order_id, status, confidence, detail, metadata)
  select
    'bank-match-' || bank_tx.id,
    bank_tx.store_id,
    bank_tx.id,
    matched_order.id,
    case
      when matched_order.id is null then 'unmatched'
      when abs(bank_tx.amount - matched_order.total) >= 0.01 then 'amount_mismatch'
      else 'matched'
    end,
    case
      when matched_order.id is null then 0
      when abs(bank_tx.amount - matched_order.total) >= 0.01 then 0.7
      else 1
    end,
    case
      when matched_order.id is null then 'Operacion importada sin pedido asociado.'
      when abs(bank_tx.amount - matched_order.total) >= 0.01 then 'Operacion coincide, pero el monto difiere.'
      else 'Operacion, metodo y monto coinciden.'
    end,
    jsonb_build_object('operation_number', bank_tx.operation_number, 'amount', bank_tx.amount)
  from public.bank_payment_transactions bank_tx
  left join lateral (
    select orders.*
    from public.orders orders
    where orders.store_id = bank_tx.store_id
      and orders.payment_method = bank_tx.method
      and lower(coalesce(orders.payment_operation_number, '')) = lower(coalesce(bank_tx.operation_number, ''))
    order by orders.created_at desc
    limit 1
  ) matched_order on true
  where bank_tx.store_id = normalized_store_id
  on conflict (id) do update
  set order_id = excluded.order_id,
      status = excluded.status,
      confidence = excluded.confidence,
      detail = excluded.detail,
      metadata = excluded.metadata,
      updated_at = now();

  return query
  select *
  from public.bank_payment_matches
  where store_id = normalized_store_id
  order by
    case status when 'unmatched' then 0 when 'amount_mismatch' then 1 when 'ambiguous' then 2 when 'duplicate' then 3 else 4 end,
    updated_at desc;
end;
$$;

grant execute on function public.match_bank_payment_transactions(text) to authenticated;

create table if not exists public.purchase_recommendation_runs (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  budget_limit numeric(10, 2) not null default 0,
  planned_spend numeric(10, 2) not null default 0,
  generated_by text not null default '',
  generated_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.purchase_recommendation_lines (
  id text primary key,
  run_id text not null references public.purchase_recommendation_runs(id) on delete cascade,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  product_id text not null references public.products(id) on delete cascade,
  product_name text not null,
  supplier_name text not null default '',
  recommended_quantity integer not null default 0 check (recommended_quantity >= 0),
  cash_commitment numeric(10, 2) not null default 0,
  decision text not null check (decision in ('buy_now', 'blocked_by_budget', 'schedule', 'watch')),
  urgency text not null check (urgency in ('critical', 'planned', 'watch')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists purchase_recommendation_lines_run_idx
on public.purchase_recommendation_lines(run_id, decision, urgency);

alter table public.purchase_recommendation_runs enable row level security;
alter table public.purchase_recommendation_lines enable row level security;
grant select, insert on public.purchase_recommendation_runs to authenticated;
grant select, insert on public.purchase_recommendation_lines to authenticated;

drop policy if exists "Purchase admins can read recommendation runs" on public.purchase_recommendation_runs;
create policy "Purchase admins can read recommendation runs"
on public.purchase_recommendation_runs for select
to authenticated
using (public.has_admin_permission('purchases.manage') or public.has_admin_permission('reports.view'));

drop policy if exists "Purchase admins can insert recommendation runs" on public.purchase_recommendation_runs;
create policy "Purchase admins can insert recommendation runs"
on public.purchase_recommendation_runs for insert
to authenticated
with check (public.has_admin_permission('purchases.manage') or public.has_admin_permission('reports.view'));

drop policy if exists "Purchase admins can read recommendation lines" on public.purchase_recommendation_lines;
create policy "Purchase admins can read recommendation lines"
on public.purchase_recommendation_lines for select
to authenticated
using (public.has_admin_permission('purchases.manage') or public.has_admin_permission('reports.view'));

drop policy if exists "Purchase admins can insert recommendation lines" on public.purchase_recommendation_lines;
create policy "Purchase admins can insert recommendation lines"
on public.purchase_recommendation_lines for insert
to authenticated
with check (public.has_admin_permission('purchases.manage') or public.has_admin_permission('reports.view'));

create table if not exists public.customer_profitability_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  customer_phone text not null,
  customer_name text not null,
  segment text not null default '',
  revenue numeric(10, 2) not null default 0,
  real_margin numeric(10, 2) not null default 0,
  real_margin_rate numeric(8, 5) not null default 0,
  discount_amount numeric(10, 2) not null default 0,
  delivery_cost numeric(10, 2) not null default 0,
  claim_cost numeric(10, 2) not null default 0,
  future_value_estimate numeric(10, 2) not null default 0,
  action text not null default 'monitor' check (action in ('monitor', 'pause_discounts', 'protect_margin', 'recover', 'retain')),
  generated_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists customer_profitability_snapshots_store_idx
on public.customer_profitability_snapshots(store_id, generated_at desc, action);

alter table public.customer_profitability_snapshots enable row level security;
grant select, insert on public.customer_profitability_snapshots to authenticated;

drop policy if exists "Admins can read customer profitability snapshots" on public.customer_profitability_snapshots;
create policy "Admins can read customer profitability snapshots"
on public.customer_profitability_snapshots for select
to authenticated
using (public.has_admin_permission('customers.read') or public.has_admin_permission('reports.view'));

drop policy if exists "Admins can insert customer profitability snapshots" on public.customer_profitability_snapshots;
create policy "Admins can insert customer profitability snapshots"
on public.customer_profitability_snapshots for insert
to authenticated
with check (public.has_admin_permission('customers.read') or public.has_admin_permission('reports.view'));

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_operational_rule_events',
      'admin_operational_rules',
      'bank_payment_matches',
      'bank_payment_transactions',
      'catalog_version_events',
      'customer_profitability_snapshots',
      'order_picking_workflow_events',
      'purchase_recommendation_lines',
      'purchase_recommendation_runs'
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
values ('043', 'admin_rules_catalog_picking_bank_purchase_customer_profit', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
