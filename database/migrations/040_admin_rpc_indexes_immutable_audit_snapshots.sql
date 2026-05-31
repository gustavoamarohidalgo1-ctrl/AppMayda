-- Specialized admin RPCs, query indexes, field permissions, immutable critical
-- audit events and server-generated report snapshots.

create index if not exists orders_store_created_idx
on public.orders(store_id, created_at desc);

create index if not exists orders_store_client_created_idx
on public.orders(store_id, client_created_at desc);

create index if not exists orders_store_status_created_idx
on public.orders(store_id, status, created_at desc);

create index if not exists orders_store_payment_status_created_idx
on public.orders(store_id, payment_status, created_at desc);

create index if not exists orders_store_payment_method_created_idx
on public.orders(store_id, payment_method, created_at desc);

create index if not exists orders_store_courier_created_idx
on public.orders(store_id, courier_email, created_at desc);

create index if not exists orders_store_customer_phone_idx
on public.orders(store_id, lower(customer_phone));

create index if not exists orders_store_customer_name_idx
on public.orders(store_id, lower(customer_name));

create index if not exists products_store_name_idx
on public.products(store_id, lower(name));

create index if not exists products_store_category_active_idx
on public.products(store_id, category_id, active);

create index if not exists products_store_active_archived_idx
on public.products(store_id, active, archived_at);

create index if not exists products_store_archived_idx
on public.products(store_id, archived_at);

create index if not exists products_store_stock_idx
on public.products(store_id, stock, min_stock);

create index if not exists products_store_barcode_idx
on public.products(store_id, lower(barcode))
where barcode is not null and barcode <> '';

create index if not exists report_snapshots_store_generated_idx
on public.report_snapshots(store_id, generated_at desc);

create or replace function public.has_admin_field_permission(field_input text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  with current_admin as (
    select
      coalesce(auth.jwt() ->> 'email', '') as email,
      public.admin_role() as role
  ),
  user_override as (
    select allowed
    from public.admin_permission_overrides
    where lower(user_email) = lower((select email from current_admin))
      and permission = 'field:' || field_input
    limit 1
  )
  select coalesce(
    (select allowed from user_override),
    case (select role from current_admin)
      when 'owner' then true
      when 'seller' then field_input = any(array[
        'order.payment',
        'product.price',
        'product.supplier',
        'promotion.discount'
      ])
      when 'cashier' then field_input = any(array[
        'cash.counted_total',
        'order.payment'
      ])
      when 'accountant' then field_input = any(array[
        'audit.metadata',
        'cash.difference',
        'cash.expected_total',
        'product.cost',
        'product.margin',
        'product.price',
        'product.supplier'
      ])
      else false
    end,
    false
  );
$$;

grant execute on function public.has_admin_field_permission(text) to authenticated;

create table if not exists public.admin_critical_audit_events (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'main' references public.stores(id) on update cascade,
  actor_email text not null default '',
  action text not null,
  entity_type text not null,
  entity_id text not null,
  detail text not null default '',
  device_id text not null default '',
  session_id text,
  metadata jsonb not null default '{}'::jsonb,
  risk_level text not null default 'high' check (risk_level in ('high', 'normal')),
  source_audit_event_id text,
  created_at timestamptz not null default now()
);

create index if not exists admin_critical_audit_store_created_idx
on public.admin_critical_audit_events(store_id, created_at desc);

create index if not exists admin_critical_audit_entity_idx
on public.admin_critical_audit_events(entity_type, entity_id, created_at desc);

create index if not exists admin_critical_audit_action_idx
on public.admin_critical_audit_events(action, created_at desc);

create or replace function public.prevent_admin_critical_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'admin_critical_audit_is_append_only';
end;
$$;

drop trigger if exists admin_critical_audit_append_only on public.admin_critical_audit_events;
create trigger admin_critical_audit_append_only
before update or delete on public.admin_critical_audit_events
for each row
execute function public.prevent_admin_critical_audit_mutation();

alter table public.admin_critical_audit_events enable row level security;
grant select, insert on public.admin_critical_audit_events to authenticated;
revoke update, delete on public.admin_critical_audit_events from authenticated;

drop policy if exists "Owners can read critical audit events" on public.admin_critical_audit_events;
create policy "Owners can read critical audit events"
on public.admin_critical_audit_events for select
to authenticated
using (public.has_admin_permission('audit.read'));

drop policy if exists "Admins can append critical audit events" on public.admin_critical_audit_events;
create policy "Admins can append critical audit events"
on public.admin_critical_audit_events for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

create or replace function public.record_admin_critical_audit_event(event_input jsonb)
returns public.admin_critical_audit_events
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_event public.admin_critical_audit_events%rowtype;
begin
  if not public.has_admin_permission('audit.read')
    and not public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.admin_critical_audit_events (
    store_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    detail,
    device_id,
    session_id,
    metadata,
    risk_level,
    source_audit_event_id
  )
  values (
    public.normalize_store_id(event_input ->> 'store_id'),
    coalesce(nullif(event_input ->> 'actor_email', ''), auth.jwt() ->> 'email', 'server'),
    coalesce(nullif(event_input ->> 'action', ''), 'critical_admin_event'),
    coalesce(nullif(event_input ->> 'entity_type', ''), 'admin'),
    coalesce(nullif(event_input ->> 'entity_id', ''), 'unknown'),
    coalesce(event_input ->> 'detail', ''),
    coalesce(nullif(event_input ->> 'device_id', ''), 'server'),
    nullif(event_input ->> 'session_id', ''),
    coalesce(event_input -> 'metadata', '{}'::jsonb),
    case when event_input ->> 'risk_level' = 'normal' then 'normal' else 'high' end,
    nullif(event_input ->> 'source_audit_event_id', '')
  )
  returning * into saved_event;

  return saved_event;
end;
$$;

grant execute on function public.record_admin_critical_audit_event(jsonb) to authenticated;

create or replace function public.record_admin_critical_table_audit_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  after_data jsonb := '{}'::jsonb;
  before_data jsonb := '{}'::jsonb;
  changed_fields text[] := '{}';
  critical_fields text[] := '{}';
  entity_id_value text;
  row_data jsonb := '{}'::jsonb;
begin
  if not public.is_admin_rpc_context()
    and not public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier']) then
    if tg_op = 'DELETE' then
      return old;
    end if;

    return new;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    before_data := to_jsonb(old);
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    after_data := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' then
    changed_fields := array_remove(public.jsonb_changed_keys(before_data, after_data), 'updated_at');
  else
    changed_fields := array[tg_op];
  end if;

  critical_fields := case tg_table_name
    when 'products' then array['price', 'cost', 'stock', 'active', 'archived_at']
    when 'orders' then array['status', 'payment_status', 'payment_method', 'discount_amount', 'total', 'courier_email']
    when 'cash_closures' then array['expected_total', 'counted_total', 'difference', 'payments']
    when 'admin_permission_overrides' then array['allowed', 'permission', 'user_email']
    when 'admin_backup_runs' then array['status', 'reason', 'summary']
    else array[tg_op]
  end;

  if tg_op = 'UPDATE' and not (changed_fields && critical_fields) then
    return new;
  end if;

  row_data := case when tg_op = 'DELETE' then before_data else after_data end;
  entity_id_value := coalesce(
    row_data ->> 'id',
    row_data ->> 'email',
    row_data ->> 'product_id',
    row_data ->> 'user_email',
    'unknown'
  );

  insert into public.admin_critical_audit_events (
    store_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    detail,
    device_id,
    session_id,
    metadata,
    risk_level
  )
  values (
    public.normalize_store_id(row_data ->> 'store_id'),
    coalesce(nullif(auth.jwt() ->> 'email', ''), 'server-trigger'),
    'critical_' || tg_table_name || '_' || lower(tg_op),
    case
      when tg_table_name = 'cash_closures' then 'cash'
      when tg_table_name = 'admin_permission_overrides' then 'permission'
      when tg_table_name = 'admin_backup_runs' then 'backup'
      else trim(trailing 's' from tg_table_name)
    end,
    entity_id_value,
    tg_table_name || ' ' || lower(tg_op) || ' critical fields',
    'server-trigger',
    null,
    jsonb_build_object(
      'admin_rpc', public.is_admin_rpc_context(),
      'changed_fields', to_jsonb(changed_fields),
      'operation', tg_op,
      'table', tg_table_name
    ),
    'high'
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists products_critical_audit on public.products;
create trigger products_critical_audit
after insert or update or delete on public.products
for each row
execute function public.record_admin_critical_table_audit_event();

drop trigger if exists orders_critical_audit on public.orders;
create trigger orders_critical_audit
after insert or update or delete on public.orders
for each row
execute function public.record_admin_critical_table_audit_event();

drop trigger if exists cash_closures_critical_audit on public.cash_closures;
create trigger cash_closures_critical_audit
after insert or update or delete on public.cash_closures
for each row
execute function public.record_admin_critical_table_audit_event();

drop trigger if exists admin_permission_overrides_critical_audit on public.admin_permission_overrides;
create trigger admin_permission_overrides_critical_audit
after insert or update or delete on public.admin_permission_overrides
for each row
execute function public.record_admin_critical_table_audit_event();

drop trigger if exists admin_backup_runs_critical_audit on public.admin_backup_runs;
create trigger admin_backup_runs_critical_audit
after insert or update or delete on public.admin_backup_runs
for each row
execute function public.record_admin_critical_table_audit_event();

create or replace function public.get_admin_order_page(
  page_input integer default 1,
  page_size_input integer default 10,
  filter_input text default 'active',
  date_filter_input text default 'all',
  payment_filter_input text default 'all',
  courier_filter_input text default 'all',
  search_input text default '',
  store_id_input text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  items_json jsonb := '[]'::jsonb;
  normalized_search text := lower(trim(coalesce(search_input, '')));
  normalized_store_id text := public.normalize_store_id(store_id_input);
  offset_value integer := greatest(0, (greatest(1, coalesce(page_input, 1)) - 1) * least(100, greatest(1, coalesce(page_size_input, 10))));
  safe_page integer := greatest(1, coalesce(page_input, 1));
  safe_page_size integer := least(100, greatest(1, coalesce(page_size_input, 10)));
  total_count integer := 0;
begin
  if not public.has_admin_permission('orders.read') then
    raise exception 'insufficient_admin_permission';
  end if;

  select count(*)
  into total_count
  from public.orders o
  where o.store_id = normalized_store_id
    and (
      filter_input = 'all'
      or (filter_input = 'active' and o.status not in ('delivered', 'cancelled'))
      or (filter_input = 'historical' and o.status in ('delivered', 'cancelled'))
      or (filter_input = 'delayed' and o.status not in ('delivered', 'cancelled') and (
        (o.status = 'ready' and coalesce(o.client_created_at, o.created_at) <= now() - interval '20 minutes')
        or (o.status <> 'ready' and coalesce(o.client_created_at, o.created_at) <= now() - interval '45 minutes')
      ))
      or o.status = filter_input
    )
    and (payment_filter_input = 'all' or o.payment_method = payment_filter_input)
    and (
      courier_filter_input = 'all'
      or (courier_filter_input = 'unassigned' and o.courier_email is null)
      or o.courier_email = courier_filter_input
    )
    and (
      date_filter_input = 'all'
      or (date_filter_input = 'today' and coalesce(o.client_created_at, o.created_at) >= date_trunc('day', now()))
      or (date_filter_input = 'week' and coalesce(o.client_created_at, o.created_at) >= date_trunc('week', now()))
    )
    and (
      normalized_search = ''
      or lower(o.id) like '%' || normalized_search || '%'
      or lower(o.customer_name) like '%' || normalized_search || '%'
      or lower(o.customer_phone) like '%' || normalized_search || '%'
      or lower(o.customer_address) like '%' || normalized_search || '%'
      or lower(coalesce(o.courier_email, '')) like '%' || normalized_search || '%'
      or lower(coalesce(o.payment_operation_number, '')) like '%' || normalized_search || '%'
      or lower(o.payment_status) like '%' || normalized_search || '%'
    );

  safe_page := least(safe_page, greatest(1, ceiling(total_count::numeric / safe_page_size)::integer));
  offset_value := greatest(0, (safe_page - 1) * safe_page_size);

  select coalesce(jsonb_agg(page_row.payload order by page_row.created_at desc, page_row.id desc), '[]'::jsonb)
  into items_json
  from (
    select
      o.created_at,
      o.id,
      to_jsonb(o) || jsonb_build_object(
        'order_items',
        coalesce((
          select jsonb_agg(to_jsonb(oi) order by oi.id asc)
          from public.order_items oi
          where oi.order_id = o.id
        ), '[]'::jsonb)
      ) as payload
    from public.orders o
    where o.store_id = normalized_store_id
      and (
        filter_input = 'all'
        or (filter_input = 'active' and o.status not in ('delivered', 'cancelled'))
        or (filter_input = 'historical' and o.status in ('delivered', 'cancelled'))
        or (filter_input = 'delayed' and o.status not in ('delivered', 'cancelled') and (
          (o.status = 'ready' and coalesce(o.client_created_at, o.created_at) <= now() - interval '20 minutes')
          or (o.status <> 'ready' and coalesce(o.client_created_at, o.created_at) <= now() - interval '45 minutes')
        ))
        or o.status = filter_input
      )
      and (payment_filter_input = 'all' or o.payment_method = payment_filter_input)
      and (
        courier_filter_input = 'all'
        or (courier_filter_input = 'unassigned' and o.courier_email is null)
        or o.courier_email = courier_filter_input
      )
      and (
        date_filter_input = 'all'
        or (date_filter_input = 'today' and coalesce(o.client_created_at, o.created_at) >= date_trunc('day', now()))
        or (date_filter_input = 'week' and coalesce(o.client_created_at, o.created_at) >= date_trunc('week', now()))
      )
      and (
        normalized_search = ''
        or lower(o.id) like '%' || normalized_search || '%'
        or lower(o.customer_name) like '%' || normalized_search || '%'
        or lower(o.customer_phone) like '%' || normalized_search || '%'
        or lower(o.customer_address) like '%' || normalized_search || '%'
        or lower(coalesce(o.courier_email, '')) like '%' || normalized_search || '%'
        or lower(coalesce(o.payment_operation_number, '')) like '%' || normalized_search || '%'
        or lower(o.payment_status) like '%' || normalized_search || '%'
      )
    order by coalesce(o.client_created_at, o.created_at) desc, o.id desc
    limit safe_page_size
    offset offset_value
  ) page_row;

  return jsonb_build_object(
    'items', items_json,
    'totalCount', total_count,
    'pageCount', greatest(1, ceiling(total_count::numeric / safe_page_size)::integer),
    'currentPage', safe_page,
    'pageSize', safe_page_size,
    'source', 'rpc'
  );
end;
$$;

grant execute on function public.get_admin_order_page(integer, integer, text, text, text, text, text, text) to authenticated;

create or replace function public.get_admin_product_page(
  page_input integer default 1,
  page_size_input integer default 12,
  filter_input text default 'all',
  category_id_input text default 'all',
  sort_input text default 'sales',
  search_input text default '',
  include_private_fields_input boolean default true,
  store_id_input text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  items_json jsonb := '[]'::jsonb;
  normalized_search text := lower(trim(coalesce(search_input, '')));
  normalized_store_id text := public.normalize_store_id(store_id_input);
  offset_value integer := greatest(0, (greatest(1, coalesce(page_input, 1)) - 1) * least(100, greatest(1, coalesce(page_size_input, 12))));
  safe_page integer := greatest(1, coalesce(page_input, 1));
  safe_page_size integer := least(100, greatest(1, coalesce(page_size_input, 12)));
  total_count integer := 0;
begin
  if not public.has_admin_permission('product.read') then
    raise exception 'insufficient_admin_permission';
  end if;

  select count(*)
  into total_count
  from public.products p
  where p.store_id = normalized_store_id
    and (category_id_input = 'all' or p.category_id = category_id_input)
    and (
      (filter_input = 'all' and p.archived_at is null)
      or (filter_input = 'active' and p.active = true and p.archived_at is null)
      or (filter_input = 'hidden' and p.active = false and p.archived_at is null)
      or (filter_input = 'archived' and p.archived_at is not null)
      or (filter_input = 'low' and p.active = true and p.archived_at is null and p.stock <= p.min_stock)
      or (filter_input = 'risk' and p.active = true and p.archived_at is null and p.stock <= p.min_stock + greatest(1, coalesce(p.sold_count, 0) / 30))
    )
    and (
      normalized_search = ''
      or lower(p.id) like '%' || normalized_search || '%'
      or lower(p.name) like '%' || normalized_search || '%'
      or lower(p.description) like '%' || normalized_search || '%'
      or lower(coalesce(p.category_id, '')) like '%' || normalized_search || '%'
      or lower(coalesce(p.tag, '')) like '%' || normalized_search || '%'
      or lower(coalesce(p.barcode, '')) like '%' || normalized_search || '%'
    );

  safe_page := least(safe_page, greatest(1, ceiling(total_count::numeric / safe_page_size)::integer));
  offset_value := greatest(0, (safe_page - 1) * safe_page_size);

  select coalesce(jsonb_agg(to_jsonb(page_row.product_row)), '[]'::jsonb)
  into items_json
  from (
    select p as product_row
    from public.products p
    where p.store_id = normalized_store_id
      and (category_id_input = 'all' or p.category_id = category_id_input)
      and (
        (filter_input = 'all' and p.archived_at is null)
        or (filter_input = 'active' and p.active = true and p.archived_at is null)
        or (filter_input = 'hidden' and p.active = false and p.archived_at is null)
        or (filter_input = 'archived' and p.archived_at is not null)
        or (filter_input = 'low' and p.active = true and p.archived_at is null and p.stock <= p.min_stock)
        or (filter_input = 'risk' and p.active = true and p.archived_at is null and p.stock <= p.min_stock + greatest(1, coalesce(p.sold_count, 0) / 30))
      )
      and (
        normalized_search = ''
        or lower(p.id) like '%' || normalized_search || '%'
        or lower(p.name) like '%' || normalized_search || '%'
        or lower(p.description) like '%' || normalized_search || '%'
        or lower(coalesce(p.category_id, '')) like '%' || normalized_search || '%'
        or lower(coalesce(p.tag, '')) like '%' || normalized_search || '%'
        or lower(coalesce(p.barcode, '')) like '%' || normalized_search || '%'
      )
    order by
      case when sort_input = 'stockAsc' then p.stock end asc,
      case when sort_input = 'stockDesc' then p.stock end desc,
      case when sort_input = 'priceAsc' then p.price end asc,
      case when sort_input = 'priceDesc' then p.price end desc,
      case when sort_input = 'sales' then p.sold_count end desc nulls last,
      p.name asc
    limit safe_page_size
    offset offset_value
  ) page_row;

  if include_private_fields_input = false then
    items_json := coalesce((
      select jsonb_agg(item - 'cost')
      from jsonb_array_elements(items_json) item
    ), '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'items', items_json,
    'totalCount', total_count,
    'pageCount', greatest(1, ceiling(total_count::numeric / safe_page_size)::integer),
    'currentPage', safe_page,
    'pageSize', safe_page_size,
    'source', 'rpc'
  );
end;
$$;

grant execute on function public.get_admin_product_page(integer, integer, text, text, text, text, boolean, text) to authenticated;

create or replace function public.get_admin_dashboard_summary(store_id_input text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(store_id_input);
begin
  if not (public.has_admin_permission('orders.read') or public.has_admin_permission('reports.view')) then
    raise exception 'insufficient_admin_permission';
  end if;

  return jsonb_build_object(
    'storeId', normalized_store_id,
    'generatedAt', now(),
    'activeOrders', (
      select count(*)
      from public.orders
      where store_id = normalized_store_id
        and status not in ('delivered', 'cancelled')
    ),
    'ordersToday', (
      select count(*)
      from public.orders
      where store_id = normalized_store_id
        and status <> 'cancelled'
        and coalesce(client_created_at, created_at) >= date_trunc('day', now())
    ),
    'salesToday', coalesce((
      select sum(total)
      from public.orders
      where store_id = normalized_store_id
        and status <> 'cancelled'
        and coalesce(client_created_at, created_at) >= date_trunc('day', now())
    ), 0),
    'salesWeek', coalesce((
      select sum(total)
      from public.orders
      where store_id = normalized_store_id
        and status <> 'cancelled'
        and coalesce(client_created_at, created_at) >= date_trunc('week', now())
    ), 0),
    'salesMonth', coalesce((
      select sum(total)
      from public.orders
      where store_id = normalized_store_id
        and status <> 'cancelled'
        and coalesce(client_created_at, created_at) >= date_trunc('month', now())
    ), 0),
    'lowStockCount', (
      select count(*)
      from public.products
      where store_id = normalized_store_id
        and active = true
        and archived_at is null
        and stock <= min_stock
    ),
    'activeProducts', (
      select count(*)
      from public.products
      where store_id = normalized_store_id
        and active = true
        and archived_at is null
    ),
    'latestSnapshot', (
      select to_jsonb(s)
      from public.report_snapshots s
      where s.store_id = normalized_store_id
      order by s.generated_at desc
      limit 1
    )
  );
end;
$$;

grant execute on function public.get_admin_dashboard_summary(text) to authenticated;

create or replace function public.get_finance_summary(
  store_id_input text default null,
  month_input date default current_date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  month_end date := (date_trunc('month', month_input)::date + interval '1 month')::date;
  month_start date := date_trunc('month', month_input)::date;
  normalized_store_id text := public.normalize_store_id(store_id_input);
begin
  if not (public.has_admin_permission('reports.view') or public.has_admin_permission('cash.manage')) then
    raise exception 'insufficient_admin_permission';
  end if;

  return jsonb_build_object(
    'storeId', normalized_store_id,
    'monthStart', month_start,
    'monthEnd', month_end - 1,
    'generatedAt', now(),
    'salesTotal', coalesce((
      select sum(total)
      from public.orders
      where store_id = normalized_store_id
        and status <> 'cancelled'
        and coalesce(client_created_at, created_at)::date >= month_start
        and coalesce(client_created_at, created_at)::date < month_end
    ), 0),
    'orderCount', (
      select count(*)
      from public.orders
      where store_id = normalized_store_id
        and status <> 'cancelled'
        and coalesce(client_created_at, created_at)::date >= month_start
        and coalesce(client_created_at, created_at)::date < month_end
    ),
    'expenseTotal', coalesce((
      select sum(amount)
      from public.operating_expenses
      where store_id = normalized_store_id
        and business_date >= month_start
        and business_date < month_end
    ), 0),
    'purchaseTotal', coalesce((
      select sum(quantity * unit_cost)
      from public.inventory_purchases
      where store_id = normalized_store_id
        and created_at::date >= month_start
        and created_at::date < month_end
    ), 0),
    'cashExpectedTotal', coalesce((
      select sum(expected_total)
      from public.cash_closures
      where store_id = normalized_store_id
        and business_date >= month_start
        and business_date < month_end
    ), 0),
    'cashCountedTotal', coalesce((
      select sum(counted_total)
      from public.cash_closures
      where store_id = normalized_store_id
        and business_date >= month_start
        and business_date < month_end
    ), 0),
    'cashDifferenceTotal', coalesce((
      select sum(difference)
      from public.cash_closures
      where store_id = normalized_store_id
        and business_date >= month_start
        and business_date < month_end
    ), 0)
  );
end;
$$;

grant execute on function public.get_finance_summary(text, date) to authenticated;

create or replace function public.run_admin_report_snapshot_job(
  store_id_input text default null,
  period_input text default 'daily',
  generated_at_input timestamptz default now()
)
returns public.report_snapshots
language plpgsql
security definer
set search_path = public
as $$
declare
  generated_date date := generated_at_input::date;
  normalized_store_id text := public.normalize_store_id(store_id_input);
  period_end_value date;
  period_start_value date;
  saved_snapshot public.report_snapshots%rowtype;
  snapshot_id text;
begin
  if period_input not in ('daily', 'weekly') then
    raise exception 'invalid_snapshot_period';
  end if;

  if not (auth.role() = 'service_role' or public.has_admin_permission('reports.view') or public.has_admin_permission('cash.manage')) then
    raise exception 'insufficient_admin_permission';
  end if;

  if period_input = 'weekly' then
    period_start_value := (generated_date - ((extract(dow from generated_date)::integer + 6) % 7));
    period_end_value := period_start_value + 6;
  else
    period_start_value := generated_date;
    period_end_value := generated_date;
  end if;

  snapshot_id := 'snapshot-' || normalized_store_id || '-' || period_input || '-' || period_start_value::text;

  insert into public.report_snapshots (
    id,
    store_id,
    period,
    period_start,
    period_end,
    generated_at,
    metrics,
    source_counts
  )
  values (
    snapshot_id,
    normalized_store_id,
    period_input,
    period_start_value,
    period_end_value,
    generated_at_input,
    jsonb_build_object(
      'averageTicket', coalesce((
        select round(avg(total)::numeric, 2)
        from public.orders
        where store_id = normalized_store_id
          and status <> 'cancelled'
          and coalesce(client_created_at, created_at)::date between period_start_value and period_end_value
      ), 0),
      'cashDifference', coalesce((
        select round(sum(difference)::numeric, 2)
        from public.cash_closures
        where store_id = normalized_store_id
          and business_date between period_start_value and period_end_value
      ), 0),
      'claimCount', (
        select count(*)
        from public.order_claims
        where store_id = normalized_store_id
          and created_at::date between period_start_value and period_end_value
      ),
      'grossMargin', coalesce((
        select round(sum(greatest(0, oi.price * oi.quantity - coalesce(p.cost, oi.price * 0.7) * oi.quantity))::numeric, 2)
        from public.order_items oi
        join public.orders o on o.id = oi.order_id
        left join public.products p on p.id = oi.product_id
        where o.store_id = normalized_store_id
          and o.status <> 'cancelled'
          and coalesce(o.client_created_at, o.created_at)::date between period_start_value and period_end_value
      ), 0),
      'lowStockCount', (
        select count(*)
        from public.products
        where store_id = normalized_store_id
          and active = true
          and archived_at is null
          and stock <= min_stock
      ),
      'orderCount', (
        select count(*)
        from public.orders
        where store_id = normalized_store_id
          and status <> 'cancelled'
          and coalesce(client_created_at, created_at)::date between period_start_value and period_end_value
      ),
      'purchaseTotal', coalesce((
        select round(sum(quantity * unit_cost)::numeric, 2)
        from public.inventory_purchases
        where store_id = normalized_store_id
          and created_at::date between period_start_value and period_end_value
      ), 0),
      'salesTotal', coalesce((
        select round(sum(total)::numeric, 2)
        from public.orders
        where store_id = normalized_store_id
          and status <> 'cancelled'
          and coalesce(client_created_at, created_at)::date between period_start_value and period_end_value
      ), 0),
      'stockValue', coalesce((
        select round(sum(greatest(0, stock) * greatest(0, coalesce(cost, price * 0.7)))::numeric, 2)
        from public.products
        where store_id = normalized_store_id
      ), 0),
      'supplierCount', (
        select count(distinct lower(trim(supplier_name)))
        from public.inventory_purchases
        where store_id = normalized_store_id
          and created_at::date between period_start_value and period_end_value
          and trim(supplier_name) <> ''
      )
    ),
    jsonb_build_object(
      'cashClosures', (
        select count(*)
        from public.cash_closures
        where store_id = normalized_store_id
          and business_date between period_start_value and period_end_value
      ),
      'claims', (
        select count(*)
        from public.order_claims
        where store_id = normalized_store_id
          and created_at::date between period_start_value and period_end_value
      ),
      'orders', (
        select count(*)
        from public.orders
        where store_id = normalized_store_id
          and status <> 'cancelled'
          and coalesce(client_created_at, created_at)::date between period_start_value and period_end_value
      ),
      'products', (
        select count(*)
        from public.products
        where store_id = normalized_store_id
      ),
      'purchases', (
        select count(*)
        from public.inventory_purchases
        where store_id = normalized_store_id
          and created_at::date between period_start_value and period_end_value
      )
    )
  )
  on conflict (id) do update
  set generated_at = excluded.generated_at,
      metrics = excluded.metrics,
      source_counts = excluded.source_counts
  returning * into saved_snapshot;

  perform public.record_server_audit_event(
    'admin_report_snapshot_generated',
    'report',
    saved_snapshot.id,
    saved_snapshot.period || ' ' || saved_snapshot.period_start::text,
    jsonb_build_object(
      'store_id', saved_snapshot.store_id,
      'period', saved_snapshot.period,
      'period_start', saved_snapshot.period_start,
      'period_end', saved_snapshot.period_end
    ),
    'normal'
  );

  return saved_snapshot;
end;
$$;

grant execute on function public.run_admin_report_snapshot_job(text, text, timestamptz) to authenticated, service_role;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_critical_audit_events',
      'report_snapshots'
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
values ('040', 'admin_rpc_indexes_immutable_audit_snapshots', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
