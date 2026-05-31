-- Admin platform controls: scoped feature flags, business observability,
-- internal notifications, granular approval policies, light warehouse
-- summaries and stronger multi-store scopes.

alter table public.approval_requests
add column if not exists store_id text not null default 'main' references public.stores(id) on update cascade;

create index if not exists approval_requests_store_status_idx
on public.approval_requests(store_id, status, created_at desc);

create table if not exists public.admin_feature_flag_rules (
  id text primary key,
  key text not null,
  enabled boolean not null default true,
  store_id text references public.stores(id) on update cascade,
  role text check (role is null or role in ('owner', 'seller', 'cashier', 'courier', 'accountant')),
  user_email text,
  environment text,
  rollout_percent integer not null default 100 check (rollout_percent >= 0 and rollout_percent <= 100),
  priority integer not null default 0,
  reason text not null default '',
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_feature_flag_rules_key_idx
on public.admin_feature_flag_rules(key, priority desc, updated_at desc);

create index if not exists admin_feature_flag_rules_scope_idx
on public.admin_feature_flag_rules(store_id, role, lower(user_email));

drop trigger if exists admin_feature_flag_rules_set_updated_at on public.admin_feature_flag_rules;
create trigger admin_feature_flag_rules_set_updated_at
before update on public.admin_feature_flag_rules
for each row
execute function public.set_updated_at();

alter table public.admin_feature_flag_rules enable row level security;
grant select, insert, update, delete on public.admin_feature_flag_rules to authenticated;

drop policy if exists "Admins can read feature flag rules" on public.admin_feature_flag_rules;
create policy "Admins can read feature flag rules"
on public.admin_feature_flag_rules for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier']));

drop policy if exists "Owners can manage feature flag rules" on public.admin_feature_flag_rules;
create policy "Owners can manage feature flag rules"
on public.admin_feature_flag_rules for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

insert into public.admin_feature_flag_rules (id, key, enabled, priority, reason, updated_by)
values
  ('flag-pos-default', 'pos', true, 0, 'POS disponible por defecto.', 'migration'),
  ('flag-advanced-reports-default', 'advanced_reports', true, 0, 'Reportes avanzados habilitados.', 'migration'),
  ('flag-promotions-default', 'promotions', true, 0, 'Promociones habilitadas.', 'migration'),
  ('flag-snapshots-default', 'snapshots', true, 0, 'Snapshots historicos habilitados.', 'migration'),
  ('flag-exports-default', 'exports', true, 0, 'Exportaciones habilitadas.', 'migration'),
  ('flag-whatsapp-default', 'whatsapp', true, 0, 'WhatsApp habilitado.', 'migration'),
  ('flag-new-permissions-default', 'new_permissions', true, 0, 'Permisos granulares habilitados.', 'migration')
on conflict (id) do nothing;

create or replace function public.resolve_admin_feature_flags(
  store_id_input text default null,
  role_input text default null,
  user_email_input text default null,
  environment_input text default 'production'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  flag_key text;
  flag_keys text[] := array[
    'advanced_reports',
    'advanced_promotions',
    'audit_center',
    'backup_recovery_drill',
    'cash_close_v2',
    'exports',
    'financial_reconciliation',
    'new_permissions',
    'pos',
    'promotions',
    'snapshots',
    'strict_remote_sync',
    'whatsapp'
  ];
  normalized_email text := lower(trim(coalesce(user_email_input, auth.jwt() ->> 'email', '')));
  normalized_role text := nullif(trim(coalesce(role_input, public.admin_role(), '')), '');
  normalized_store_id text := public.normalize_store_id(store_id_input);
  resolved_enabled boolean;
  result jsonb := '{}'::jsonb;
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  foreach flag_key in array flag_keys
  loop
    select rule.enabled
    into resolved_enabled
    from public.admin_feature_flag_rules rule
    where rule.key = flag_key
      and (rule.environment is null or rule.environment = environment_input)
      and (rule.store_id is null or rule.store_id = normalized_store_id)
      and (rule.role is null or rule.role = normalized_role)
      and (rule.user_email is null or lower(rule.user_email) = normalized_email)
      and rule.rollout_percent > 0
      and (
        rule.rollout_percent >= 100
        or abs(hashtext(flag_key || ':' || normalized_store_id || ':' || normalized_email || ':' || coalesce(normalized_role, ''))) % 100 < rule.rollout_percent
      )
    order by
      rule.priority desc,
      (rule.user_email is not null) desc,
      (rule.role is not null) desc,
      (rule.store_id is not null) desc,
      rule.updated_at desc
    limit 1;

    result := result || jsonb_build_object(flag_key, coalesce(resolved_enabled, true));
  end loop;

  return result;
end;
$$;

grant execute on function public.resolve_admin_feature_flags(text, text, text, text) to authenticated;

create table if not exists public.business_observability_events (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  kind text not null check (kind in ('cash_difference', 'critical_stock', 'delayed_order', 'snapshot_stale', 'stuck_payment', 'unassigned_order')),
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  entity_id text not null,
  title text not null,
  detail text not null default '',
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  metadata jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists business_observability_store_status_idx
on public.business_observability_events(store_id, status, severity, last_seen_at desc);

drop trigger if exists business_observability_events_set_updated_at on public.business_observability_events;
create trigger business_observability_events_set_updated_at
before update on public.business_observability_events
for each row
execute function public.set_updated_at();

alter table public.business_observability_events enable row level security;
grant select, insert, update on public.business_observability_events to authenticated;

drop policy if exists "Admins can read business observability events" on public.business_observability_events;
create policy "Admins can read business observability events"
on public.business_observability_events for select
to authenticated
using (public.has_admin_permission('orders.read') or public.has_admin_permission('reports.view'));

drop policy if exists "Owners can manage business observability events" on public.business_observability_events;
create policy "Owners can manage business observability events"
on public.business_observability_events for update
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

create table if not exists public.internal_notifications (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  kind text not null,
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  target text not null check (target in ('cash', 'orders', 'products', 'reports', 'sync', 'team')),
  title text not null,
  detail text not null default '',
  entity_type text not null default '',
  entity_id text not null default '',
  status text not null default 'unread' check (status in ('unread', 'read', 'done')),
  assigned_to text,
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists internal_notifications_store_status_idx
on public.internal_notifications(store_id, status, severity, created_at desc);

drop trigger if exists internal_notifications_set_updated_at on public.internal_notifications;
create trigger internal_notifications_set_updated_at
before update on public.internal_notifications
for each row
execute function public.set_updated_at();

alter table public.internal_notifications enable row level security;
grant select, insert, update on public.internal_notifications to authenticated;

drop policy if exists "Admins can read internal notifications" on public.internal_notifications;
create policy "Admins can read internal notifications"
on public.internal_notifications for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Admins can manage internal notifications" on public.internal_notifications;
create policy "Admins can manage internal notifications"
on public.internal_notifications for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

create or replace function public.refresh_business_observability(store_id_input text default null)
returns setof public.business_observability_events
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(store_id_input);
  latest_snapshot public.report_snapshots%rowtype;
begin
  if not (public.has_admin_permission('orders.read') or public.has_admin_permission('reports.view')) then
    raise exception 'insufficient_admin_permission';
  end if;

  insert into public.business_observability_events (id, store_id, kind, severity, entity_id, title, detail, metadata)
  select
    'business-delayed_order-' || normalized_store_id || '-' || orders.id,
    normalized_store_id,
    'delayed_order',
    case when orders.status = 'ready' then 'high' else 'critical' end,
    orders.id,
    'Pedido demorado ' || orders.id,
    orders.customer_name || ' lleva demasiado tiempo en ' || orders.status || '.',
    jsonb_build_object('status', orders.status, 'created_at', coalesce(orders.client_created_at, orders.created_at))
  from public.orders
  where orders.store_id = normalized_store_id
    and orders.status not in ('delivered', 'cancelled')
    and (
      (orders.status = 'ready' and coalesce(orders.client_created_at, orders.created_at) <= now() - interval '20 minutes')
      or (orders.status <> 'ready' and coalesce(orders.client_created_at, orders.created_at) <= now() - interval '45 minutes')
    )
  on conflict (id) do update
  set severity = excluded.severity,
      detail = excluded.detail,
      metadata = excluded.metadata,
      status = 'open',
      last_seen_at = now();

  insert into public.business_observability_events (id, store_id, kind, severity, entity_id, title, detail, metadata)
  select
    'business-stuck_payment-' || normalized_store_id || '-' || orders.id,
    normalized_store_id,
    'stuck_payment',
    case when orders.payment_status = 'review_required' then 'critical' else 'high' end,
    orders.id,
    'Pago atascado ' || orders.id,
    orders.payment_method || ' esta ' || orders.payment_status || '.',
    jsonb_build_object('payment_status', orders.payment_status, 'payment_method', orders.payment_method)
  from public.orders
  where orders.store_id = normalized_store_id
    and orders.status <> 'cancelled'
    and orders.payment_method in ('Yape', 'Plin')
    and (
      orders.payment_status = 'review_required'
      or (
        orders.payment_status = 'pending'
        and coalesce(orders.payment_proof_submitted_at, orders.created_at) <= now() - interval '30 minutes'
      )
    )
  on conflict (id) do update
  set severity = excluded.severity,
      detail = excluded.detail,
      metadata = excluded.metadata,
      status = 'open',
      last_seen_at = now();

  insert into public.business_observability_events (id, store_id, kind, severity, entity_id, title, detail, metadata)
  select
    'business-critical_stock-' || normalized_store_id || '-' || products.id,
    normalized_store_id,
    'critical_stock',
    case when products.stock <= 0 then 'critical' else 'high' end,
    products.id,
    'Stock critico: ' || products.name,
    products.stock || ' ' || products.unit || '; minimo ' || products.min_stock || '.',
    jsonb_build_object('stock', products.stock, 'min_stock', products.min_stock)
  from public.products
  where products.store_id = normalized_store_id
    and products.active = true
    and products.archived_at is null
    and products.stock <= products.min_stock
  on conflict (id) do update
  set severity = excluded.severity,
      detail = excluded.detail,
      metadata = excluded.metadata,
      status = 'open',
      last_seen_at = now();

  insert into public.business_observability_events (id, store_id, kind, severity, entity_id, title, detail, metadata)
  select
    'business-cash_difference-' || normalized_store_id || '-' || cash_closures.id,
    normalized_store_id,
    'cash_difference',
    case when abs(cash_closures.difference) >= 5 then 'critical' else 'high' end,
    cash_closures.id,
    'Caja descuadrada',
    'Diferencia S/ ' || cash_closures.difference || ' en ' || cash_closures.business_date || '.',
    jsonb_build_object('difference', cash_closures.difference, 'business_date', cash_closures.business_date)
  from public.cash_closures
  where cash_closures.store_id = normalized_store_id
    and cash_closures.business_date >= current_date - 7
    and abs(cash_closures.difference) >= 1
  on conflict (id) do update
  set severity = excluded.severity,
      detail = excluded.detail,
      metadata = excluded.metadata,
      status = 'open',
      last_seen_at = now();

  insert into public.business_observability_events (id, store_id, kind, severity, entity_id, title, detail, metadata)
  select
    'business-unassigned_order-' || normalized_store_id || '-' || orders.id,
    normalized_store_id,
    'unassigned_order',
    'medium',
    orders.id,
    'Pedido sin repartidor ' || orders.id,
    orders.customer_name || ' sigue sin repartidor asignado.',
    jsonb_build_object('created_at', coalesce(orders.client_created_at, orders.created_at))
  from public.orders
  where orders.store_id = normalized_store_id
    and orders.status in ('pending', 'confirmed', 'ready')
    and orders.delivery_method = 'delivery'
    and orders.courier_email is null
    and coalesce(orders.client_created_at, orders.created_at) <= now() - interval '15 minutes'
  on conflict (id) do update
  set detail = excluded.detail,
      metadata = excluded.metadata,
      status = 'open',
      last_seen_at = now();

  select *
  into latest_snapshot
  from public.report_snapshots
  where store_id = normalized_store_id
  order by generated_at desc
  limit 1;

  if latest_snapshot.id is null or latest_snapshot.generated_at <= now() - interval '25 hours' then
    insert into public.business_observability_events (id, store_id, kind, severity, entity_id, title, detail, metadata)
    values (
      'business-snapshot_stale-' || normalized_store_id,
      normalized_store_id,
      'snapshot_stale',
      case when latest_snapshot.id is null then 'high' else 'medium' end,
      coalesce(latest_snapshot.id, normalized_store_id),
      'Snapshot vencido',
      case
        when latest_snapshot.id is null then 'No hay snapshot generado para esta tienda.'
        else 'Ultimo snapshot: ' || latest_snapshot.generated_at::text
      end,
      jsonb_build_object('latest_snapshot_id', latest_snapshot.id)
    )
    on conflict (id) do update
    set severity = excluded.severity,
        detail = excluded.detail,
        metadata = excluded.metadata,
        status = 'open',
        last_seen_at = now();
  end if;

  insert into public.internal_notifications (
    id,
    store_id,
    kind,
    severity,
    target,
    title,
    detail,
    entity_type,
    entity_id,
    metadata
  )
  select
    'notif-' || events.id,
    events.store_id,
    'business_observability',
    events.severity,
    case events.kind
      when 'cash_difference' then 'cash'
      when 'critical_stock' then 'products'
      when 'snapshot_stale' then 'reports'
      else 'orders'
    end,
    events.title,
    events.detail,
    events.kind,
    events.entity_id,
    events.metadata
  from public.business_observability_events events
  where events.store_id = normalized_store_id
    and events.status = 'open'
  on conflict (id) do update
  set severity = excluded.severity,
      title = excluded.title,
      detail = excluded.detail,
      metadata = excluded.metadata,
      status = 'unread',
      updated_at = now();

  return query
  select *
  from public.business_observability_events
  where store_id = normalized_store_id
    and status = 'open'
  order by
    case severity when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,
    last_seen_at desc;
end;
$$;

grant execute on function public.refresh_business_observability(text) to authenticated;

create table if not exists public.approval_policy_rules (
  id text primary key,
  store_id text references public.stores(id) on update cascade,
  action text not null,
  enabled boolean not null default true,
  requires_owner boolean not null default true,
  minimum_reason_length integer not null default 12 check (minimum_reason_length >= 0),
  amount_threshold numeric(10, 2),
  rate_threshold numeric(6, 4),
  role text check (role is null or role in ('owner', 'seller', 'cashier', 'courier', 'accountant')),
  reason text not null default '',
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists approval_policy_rules_action_idx
on public.approval_policy_rules(action, store_id, role);

drop trigger if exists approval_policy_rules_set_updated_at on public.approval_policy_rules;
create trigger approval_policy_rules_set_updated_at
before update on public.approval_policy_rules
for each row
execute function public.set_updated_at();

alter table public.approval_policy_rules enable row level security;
grant select, insert, update, delete on public.approval_policy_rules to authenticated;

drop policy if exists "Admins can read approval policies" on public.approval_policy_rules;
create policy "Admins can read approval policies"
on public.approval_policy_rules for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier']));

drop policy if exists "Owners can manage approval policies" on public.approval_policy_rules;
create policy "Owners can manage approval policies"
on public.approval_policy_rules for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

insert into public.approval_policy_rules (
  id,
  action,
  amount_threshold,
  rate_threshold,
  reason,
  updated_by
)
values
  ('approval-price-change-large', 'price_change_large', null, 0.15, 'Cambios grandes de precio.', 'migration'),
  ('approval-discount-large', 'discount_large', 20, 0.12, 'Descuentos altos.', 'migration'),
  ('approval-refund-payment', 'refund_payment', 0, null, 'Reembolsos.', 'migration'),
  ('approval-product-archive', 'product_archive', 0, null, 'Archivar productos.', 'migration'),
  ('approval-cash-adjustment', 'cash_adjustment', 1, null, 'Ajustes de caja.', 'migration'),
  ('approval-permission-override', 'permission_override', 0, null, 'Permisos granulares.', 'migration'),
  ('approval-feature-flag-change', 'feature_flag_change', 0, null, 'Cambios de feature flags.', 'migration'),
  ('approval-store-transfer', 'store_transfer', 0, null, 'Transferencias entre tiendas.', 'migration')
on conflict (id) do nothing;

create or replace function public.request_granular_approval(approval_input jsonb)
returns public.approval_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  action_value text := coalesce(nullif(approval_input ->> 'action', ''), 'manual_approval');
  normalized_store_id text := public.normalize_store_id(approval_input ->> 'store_id');
  request_id text := coalesce(
    nullif(approval_input ->> 'id', ''),
    'approval-' || action_value || '-' || coalesce(nullif(approval_input ->> 'target_id', ''), 'target') || '-' || extract(epoch from now())::bigint
  );
  saved_request public.approval_requests%rowtype;
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.approval_requests (
    id,
    store_id,
    target_id,
    action,
    title,
    detail,
    status,
    requested_by,
    requested_role,
    reason,
    requirement,
    evidence
  )
  values (
    request_id,
    normalized_store_id,
    coalesce(nullif(approval_input ->> 'target_id', ''), 'unknown'),
    action_value,
    coalesce(nullif(approval_input ->> 'title', ''), 'Aprobacion granular'),
    coalesce(approval_input ->> 'detail', ''),
    coalesce(nullif(approval_input ->> 'status', ''), 'pending_owner'),
    coalesce(nullif(approval_input ->> 'requested_by', ''), auth.jwt() ->> 'email', 'admin'),
    coalesce(nullif(approval_input ->> 'requested_role', ''), public.admin_role(), 'seller'),
    coalesce(approval_input ->> 'reason', ''),
    coalesce(approval_input -> 'requirement', '{}'::jsonb),
    coalesce(approval_input -> 'evidence', '{}'::jsonb)
  )
  on conflict (id) do update
  set status = excluded.status,
      reason = excluded.reason,
      evidence = excluded.evidence,
      updated_at = now()
  returning * into saved_request;

  return saved_request;
end;
$$;

grant execute on function public.request_granular_approval(jsonb) to authenticated;

create table if not exists public.daily_sales_summary (
  store_id text not null references public.stores(id) on update cascade,
  business_date date not null,
  order_count integer not null default 0,
  sales_total numeric(12, 2) not null default 0,
  gross_margin numeric(12, 2) not null default 0,
  average_ticket numeric(12, 2) not null default 0,
  generated_at timestamptz not null default now(),
  primary key (store_id, business_date)
);

create table if not exists public.product_margin_summary (
  store_id text not null references public.stores(id) on update cascade,
  business_date date not null,
  product_id text not null,
  product_name text not null default '',
  quantity integer not null default 0,
  revenue numeric(12, 2) not null default 0,
  cost_total numeric(12, 2) not null default 0,
  gross_margin numeric(12, 2) not null default 0,
  generated_at timestamptz not null default now(),
  primary key (store_id, business_date, product_id)
);

create table if not exists public.customer_summary (
  store_id text not null references public.stores(id) on update cascade,
  customer_phone text not null,
  customer_name text not null default '',
  order_count integer not null default 0,
  sales_total numeric(12, 2) not null default 0,
  average_ticket numeric(12, 2) not null default 0,
  last_order_at timestamptz,
  generated_at timestamptz not null default now(),
  primary key (store_id, customer_phone)
);

create table if not exists public.cash_summary (
  store_id text not null references public.stores(id) on update cascade,
  business_date date not null,
  closure_count integer not null default 0,
  expected_total numeric(12, 2) not null default 0,
  counted_total numeric(12, 2) not null default 0,
  difference numeric(12, 2) not null default 0,
  generated_at timestamptz not null default now(),
  primary key (store_id, business_date)
);

alter table public.daily_sales_summary enable row level security;
alter table public.product_margin_summary enable row level security;
alter table public.customer_summary enable row level security;
alter table public.cash_summary enable row level security;

grant select, insert, update on public.daily_sales_summary to authenticated;
grant select, insert, update on public.product_margin_summary to authenticated;
grant select, insert, update on public.customer_summary to authenticated;
grant select, insert, update on public.cash_summary to authenticated;

drop policy if exists "Report admins can read daily sales summary" on public.daily_sales_summary;
create policy "Report admins can read daily sales summary"
on public.daily_sales_summary for select
to authenticated
using (public.has_admin_permission('reports.view'));

drop policy if exists "Report admins can read product margin summary" on public.product_margin_summary;
create policy "Report admins can read product margin summary"
on public.product_margin_summary for select
to authenticated
using (public.has_admin_permission('reports.view'));

drop policy if exists "Report admins can read customer summary" on public.customer_summary;
create policy "Report admins can read customer summary"
on public.customer_summary for select
to authenticated
using (public.has_admin_permission('reports.view') or public.has_admin_permission('customers.read'));

drop policy if exists "Report admins can read cash summary" on public.cash_summary;
create policy "Report admins can read cash summary"
on public.cash_summary for select
to authenticated
using (public.has_admin_permission('reports.view') or public.has_admin_permission('cash.manage'));

create or replace function public.refresh_light_data_warehouse(
  store_id_input text default null,
  business_date_input date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(store_id_input);
begin
  if not (auth.role() = 'service_role' or public.has_admin_permission('reports.view')) then
    raise exception 'insufficient_admin_permission';
  end if;

  insert into public.daily_sales_summary (
    store_id,
    business_date,
    order_count,
    sales_total,
    gross_margin,
    average_ticket,
    generated_at
  )
  with scoped_orders as (
    select *
    from public.orders
    where store_id = normalized_store_id
      and status <> 'cancelled'
      and coalesce(client_created_at, created_at)::date = business_date_input
  ),
  margin_totals as (
    select coalesce(round(sum(greatest(
      0,
      order_items.price * order_items.quantity - coalesce(products.cost, order_items.price * 0.7) * order_items.quantity
    ))::numeric, 2), 0) as gross_margin
    from public.order_items
    join scoped_orders on scoped_orders.id = order_items.order_id
    left join public.products on products.id = order_items.product_id
  )
  select
    normalized_store_id,
    business_date_input,
    count(scoped_orders.id),
    coalesce(round(sum(scoped_orders.total)::numeric, 2), 0),
    (select gross_margin from margin_totals),
    coalesce(round(avg(scoped_orders.total)::numeric, 2), 0),
    now()
  from scoped_orders
  on conflict (store_id, business_date) do update
  set order_count = excluded.order_count,
      sales_total = excluded.sales_total,
      gross_margin = excluded.gross_margin,
      average_ticket = excluded.average_ticket,
      generated_at = excluded.generated_at;

  delete from public.product_margin_summary
  where store_id = normalized_store_id
    and business_date = business_date_input;

  insert into public.product_margin_summary (
    store_id,
    business_date,
    product_id,
    product_name,
    quantity,
    revenue,
    cost_total,
    gross_margin,
    generated_at
  )
  select
    normalized_store_id,
    business_date_input,
    order_items.product_id,
    max(order_items.product_name),
    sum(order_items.quantity),
    round(sum(order_items.price * order_items.quantity)::numeric, 2),
    round(sum(coalesce(products.cost, order_items.price * 0.7) * order_items.quantity)::numeric, 2),
    round(sum(order_items.price * order_items.quantity - coalesce(products.cost, order_items.price * 0.7) * order_items.quantity)::numeric, 2),
    now()
  from public.order_items
  join public.orders on orders.id = order_items.order_id
  left join public.products on products.id = order_items.product_id
  where orders.store_id = normalized_store_id
    and orders.status <> 'cancelled'
    and coalesce(orders.client_created_at, orders.created_at)::date = business_date_input
  group by order_items.product_id;

  insert into public.customer_summary (
    store_id,
    customer_phone,
    customer_name,
    order_count,
    sales_total,
    average_ticket,
    last_order_at,
    generated_at
  )
  select
    normalized_store_id,
    regexp_replace(customer_phone, '\D', '', 'g'),
    max(customer_name),
    count(*),
    round(sum(total)::numeric, 2),
    round(avg(total)::numeric, 2),
    max(coalesce(client_created_at, created_at)),
    now()
  from public.orders
  where store_id = normalized_store_id
    and status <> 'cancelled'
    and regexp_replace(customer_phone, '\D', '', 'g') <> ''
  group by regexp_replace(customer_phone, '\D', '', 'g')
  on conflict (store_id, customer_phone) do update
  set customer_name = excluded.customer_name,
      order_count = excluded.order_count,
      sales_total = excluded.sales_total,
      average_ticket = excluded.average_ticket,
      last_order_at = excluded.last_order_at,
      generated_at = excluded.generated_at;

  insert into public.cash_summary (
    store_id,
    business_date,
    closure_count,
    expected_total,
    counted_total,
    difference,
    generated_at
  )
  select
    normalized_store_id,
    business_date_input,
    count(*),
    coalesce(round(sum(expected_total)::numeric, 2), 0),
    coalesce(round(sum(counted_total)::numeric, 2), 0),
    coalesce(round(sum(difference)::numeric, 2), 0),
    now()
  from public.cash_closures
  where store_id = normalized_store_id
    and business_date = business_date_input
  on conflict (store_id, business_date) do update
  set closure_count = excluded.closure_count,
      expected_total = excluded.expected_total,
      counted_total = excluded.counted_total,
      difference = excluded.difference,
      generated_at = excluded.generated_at;

  return jsonb_build_object(
    'generatedAt', now(),
    'dailySales', coalesce((
      select jsonb_agg(jsonb_build_object(
        'storeId', store_id,
        'businessDate', business_date,
        'orderCount', order_count,
        'salesTotal', sales_total,
        'grossMargin', gross_margin,
        'averageTicket', average_ticket
      ))
      from public.daily_sales_summary
      where store_id = normalized_store_id
        and business_date = business_date_input
    ), '[]'::jsonb),
    'productMargins', coalesce((
      select jsonb_agg(jsonb_build_object(
        'storeId', store_id,
        'businessDate', business_date,
        'productId', product_id,
        'productName', product_name,
        'quantity', quantity,
        'revenue', revenue,
        'costTotal', cost_total,
        'grossMargin', gross_margin
      ))
      from public.product_margin_summary
      where store_id = normalized_store_id
        and business_date = business_date_input
    ), '[]'::jsonb),
    'customers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'storeId', store_id,
        'customerPhone', customer_phone,
        'customerName', customer_name,
        'orderCount', order_count,
        'salesTotal', sales_total,
        'averageTicket', average_ticket,
        'lastOrderAt', last_order_at
      ))
      from public.customer_summary
      where store_id = normalized_store_id
    ), '[]'::jsonb),
    'cash', coalesce((
      select jsonb_agg(jsonb_build_object(
        'storeId', store_id,
        'businessDate', business_date,
        'closureCount', closure_count,
        'expectedTotal', expected_total,
        'countedTotal', counted_total,
        'difference', difference
      ))
      from public.cash_summary
      where store_id = normalized_store_id
        and business_date = business_date_input
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.refresh_light_data_warehouse(text, date) to authenticated, service_role;

create table if not exists public.admin_store_scopes (
  user_email text not null,
  store_id text not null references public.stores(id) on update cascade,
  role text check (role is null or role in ('owner', 'seller', 'cashier', 'courier', 'accountant')),
  can_read boolean not null default true,
  can_write boolean not null default false,
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_email, store_id)
);

create index if not exists admin_store_scopes_store_idx
on public.admin_store_scopes(store_id, lower(user_email));

drop trigger if exists admin_store_scopes_set_updated_at on public.admin_store_scopes;
create trigger admin_store_scopes_set_updated_at
before update on public.admin_store_scopes
for each row
execute function public.set_updated_at();

alter table public.admin_store_scopes enable row level security;
grant select, insert, update, delete on public.admin_store_scopes to authenticated;

drop policy if exists "Admins can read own store scopes" on public.admin_store_scopes;
create policy "Admins can read own store scopes"
on public.admin_store_scopes for select
to authenticated
using (
  public.has_admin_role(array['owner'])
  or lower(user_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

drop policy if exists "Owners can manage store scopes" on public.admin_store_scopes;
create policy "Owners can manage store scopes"
on public.admin_store_scopes for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create table if not exists public.store_transfer_requests (
  id text primary key,
  from_store_id text not null references public.stores(id) on update cascade,
  to_store_id text not null references public.stores(id) on update cascade,
  product_id text not null,
  product_name text not null default '',
  quantity integer not null check (quantity > 0),
  status text not null default 'pending_owner' check (status in ('pending_owner', 'approved', 'in_transit', 'received', 'cancelled')),
  requested_by text not null default '',
  approved_by text,
  approved_at timestamptz,
  reason text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists store_transfer_requests_status_idx
on public.store_transfer_requests(from_store_id, to_store_id, status, created_at desc);

drop trigger if exists store_transfer_requests_set_updated_at on public.store_transfer_requests;
create trigger store_transfer_requests_set_updated_at
before update on public.store_transfer_requests
for each row
execute function public.set_updated_at();

alter table public.store_transfer_requests enable row level security;
grant select, insert, update on public.store_transfer_requests to authenticated;

drop policy if exists "Admins can read store transfer requests" on public.store_transfer_requests;
create policy "Admins can read store transfer requests"
on public.store_transfer_requests for select
to authenticated
using (public.has_admin_permission('product.read') or public.has_admin_permission('purchases.manage'));

drop policy if exists "Inventory admins can create transfer requests" on public.store_transfer_requests;
create policy "Inventory admins can create transfer requests"
on public.store_transfer_requests for insert
to authenticated
with check (public.has_admin_permission('product.stock.write') or public.has_admin_permission('purchases.manage'));

drop policy if exists "Owners can update transfer requests" on public.store_transfer_requests;
create policy "Owners can update transfer requests"
on public.store_transfer_requests for update
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create or replace function public.get_admin_store_context(user_email_input text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  normalized_email text := lower(trim(coalesce(user_email_input, auth.jwt() ->> 'email', '')));
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  return jsonb_build_object(
    'stores', coalesce((
      select jsonb_agg(to_jsonb(stores) order by stores.name)
      from public.stores
      where stores.status = 'active'
        and (
          public.has_admin_role(array['owner'])
          or exists (
            select 1
            from public.admin_store_scopes scopes
            where scopes.store_id = stores.id
              and lower(scopes.user_email) = normalized_email
              and (scopes.can_read or scopes.can_write)
          )
          or stores.id = 'main'
        )
    ), '[]'::jsonb),
    'scopes', coalesce((
      select jsonb_agg(to_jsonb(scopes) order by scopes.store_id)
      from public.admin_store_scopes scopes
      where lower(scopes.user_email) = normalized_email
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.get_admin_store_context(text) to authenticated;

create or replace function public.request_store_transfer(transfer_input jsonb)
returns public.store_transfer_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  from_store text := public.normalize_store_id(transfer_input ->> 'from_store_id');
  next_id text := coalesce(
    nullif(transfer_input ->> 'id', ''),
    'transfer-' || from_store || '-' || public.normalize_store_id(transfer_input ->> 'to_store_id') || '-' || coalesce(nullif(transfer_input ->> 'product_id', ''), 'product') || '-' || extract(epoch from now())::bigint
  );
  saved_request public.store_transfer_requests%rowtype;
  to_store text := public.normalize_store_id(transfer_input ->> 'to_store_id');
begin
  if not (public.has_admin_permission('product.stock.write') or public.has_admin_permission('purchases.manage')) then
    raise exception 'insufficient_admin_permission';
  end if;

  if from_store = to_store then
    raise exception 'store_transfer_requires_distinct_stores';
  end if;

  insert into public.store_transfer_requests (
    id,
    from_store_id,
    to_store_id,
    product_id,
    product_name,
    quantity,
    requested_by,
    reason,
    metadata
  )
  values (
    next_id,
    from_store,
    to_store,
    coalesce(nullif(transfer_input ->> 'product_id', ''), 'unknown'),
    coalesce(transfer_input ->> 'product_name', ''),
    greatest(1, coalesce((transfer_input ->> 'quantity')::integer, 1)),
    coalesce(nullif(transfer_input ->> 'requested_by', ''), auth.jwt() ->> 'email', 'admin'),
    coalesce(transfer_input ->> 'reason', ''),
    coalesce(transfer_input -> 'metadata', '{}'::jsonb)
  )
  on conflict (id) do update
  set quantity = excluded.quantity,
      reason = excluded.reason,
      metadata = excluded.metadata,
      updated_at = now()
  returning * into saved_request;

  return saved_request;
end;
$$;

grant execute on function public.request_store_transfer(jsonb) to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_feature_flag_rules',
      'business_observability_events',
      'internal_notifications',
      'approval_policy_rules',
      'daily_sales_summary',
      'product_margin_summary',
      'customer_summary',
      'cash_summary',
      'admin_store_scopes',
      'store_transfer_requests'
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
values ('041', 'admin_platform_flags_observability_inbox_warehouse_stores', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
