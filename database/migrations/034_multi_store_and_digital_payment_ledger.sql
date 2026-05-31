create table if not exists public.stores (
  id text primary key,
  name text not null,
  address text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.stores (id, name, status)
values ('main', 'Mayda Principal', 'active')
on conflict (id) do update
set name = excluded.name,
    status = excluded.status;

create or replace function public.normalize_store_id(store_id_input text)
returns text
language sql
immutable
as $$
  select coalesce(nullif(lower(regexp_replace(trim(coalesce(store_id_input, '')), '[^a-z0-9_-]+', '-', 'g')), ''), 'main')
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'products',
    'orders',
    'admin_users',
    'stock_movements',
    'cash_closures',
    'cash_shifts',
    'order_status_history',
    'order_courier_history',
    'order_payment_history',
    'audit_events',
    'admin_backup_runs',
    'app_error_events',
    'inventory_purchases',
    'operating_expenses',
    'customer_profiles'
  ]
  loop
    execute format('alter table public.%I add column if not exists store_id text not null default ''main''', table_name);
    execute format('update public.%I set store_id = public.normalize_store_id(store_id) where store_id is null or trim(store_id) = ''''', table_name);
    execute format('alter table public.%I alter column store_id set default ''main''', table_name);
    execute format('alter table public.%I alter column store_id set not null', table_name);

    if not exists (
      select 1
      from pg_constraint
      where conname = table_name || '_store_id_fkey'
        and conrelid = format('public.%I', table_name)::regclass
    ) then
      execute format(
        'alter table public.%I add constraint %I foreign key (store_id) references public.stores(id) on update cascade',
        table_name,
        table_name || '_store_id_fkey'
      );
    end if;
  end loop;
end $$;

alter table public.cash_closures
drop constraint if exists cash_closures_business_date_key;

create unique index if not exists cash_closures_store_business_date_key
on public.cash_closures(store_id, business_date);

create or replace function public.close_cash_day(closure_input jsonb)
returns public.cash_closures
language plpgsql
security definer
set search_path = public
as $$
declare
  next_business_date date := coalesce(nullif(closure_input ->> 'business_date', '')::date, current_date);
  next_store_id text := public.normalize_store_id(closure_input ->> 'store_id');
  requested_closure_id text := nullif(trim(coalesce(closure_input ->> 'id', '')), '');
  next_closure_id text := coalesce(
    requested_closure_id,
    case
      when next_store_id = 'main' then 'cash-' || next_business_date::text
      else 'cash-' || next_store_id || '-' || next_business_date::text
    end
  );
  next_shift_id text := coalesce(
    nullif(trim(coalesce(closure_input ->> 'shift_id', '')), ''),
    'shift-' || next_store_id || '-' || next_business_date::text || '-server'
  );
  next_difference numeric := coalesce((closure_input ->> 'difference')::numeric, 0);
  next_difference_reason text := nullif(trim(coalesce(closure_input ->> 'difference_reason', '')), '');
  next_opened_at timestamptz := coalesce(nullif(closure_input ->> 'opened_at', '')::timestamptz, now());
  next_opened_by text := coalesce(nullif(trim(coalesce(closure_input ->> 'opened_by', '')), ''), auth.jwt() ->> 'email', 'admin');
  next_closed_at timestamptz := coalesce(nullif(closure_input ->> 'closed_at', '')::timestamptz, now());
  next_closed_by text := coalesce(nullif(trim(coalesce(closure_input ->> 'closed_by', '')), ''), auth.jwt() ->> 'email', 'admin');
  saved_closure public.cash_closures%rowtype;
begin
  perform set_config('appmayda.admin_rpc', 'true', true);

  if not public.has_admin_role(array['owner', 'cashier']) then
    raise exception 'insufficient_admin_role';
  end if;

  if abs(next_difference) >= 0.01 and next_difference_reason is null then
    raise exception 'cash_difference_reason_required';
  end if;

  if not public.claim_admin_rpc_action(
    closure_input ->> 'client_action_id',
    'cash_day_closed',
    'report',
    next_closure_id
  ) then
    select *
    into saved_closure
    from public.cash_closures
    where id = next_closure_id;

    if found then
      return saved_closure;
    end if;

    raise exception 'idempotent_action_result_not_found';
  end if;

  insert into public.cash_closures (
    id,
    store_id,
    business_date,
    shift_id,
    opened_at,
    opened_by,
    expected_total,
    counted_total,
    difference,
    difference_reason,
    payments,
    snapshot,
    notes,
    closed_by,
    closed_at
  )
  values (
    next_closure_id,
    next_store_id,
    next_business_date,
    next_shift_id,
    next_opened_at,
    next_opened_by,
    greatest(coalesce((closure_input ->> 'expected_total')::numeric, 0), 0),
    greatest(coalesce((closure_input ->> 'counted_total')::numeric, 0), 0),
    next_difference,
    coalesce(next_difference_reason, ''),
    coalesce(closure_input -> 'payments', '[]'::jsonb),
    coalesce(closure_input -> 'snapshot', '{}'::jsonb),
    coalesce(closure_input ->> 'notes', ''),
    next_closed_by,
    next_closed_at
  )
  on conflict (store_id, business_date) do update
  set shift_id = excluded.shift_id,
      opened_at = excluded.opened_at,
      opened_by = excluded.opened_by,
      expected_total = excluded.expected_total,
      counted_total = excluded.counted_total,
      difference = excluded.difference,
      difference_reason = excluded.difference_reason,
      payments = excluded.payments,
      snapshot = excluded.snapshot,
      notes = excluded.notes,
      closed_by = excluded.closed_by,
      closed_at = excluded.closed_at
  returning * into saved_closure;

  insert into public.cash_shifts (
    id,
    store_id,
    business_date,
    status,
    opened_at,
    opened_by,
    opening_note,
    closed_at,
    closed_by,
    closing_note,
    closure_id
  )
  values (
    next_shift_id,
    next_store_id,
    next_business_date,
    'closed',
    next_opened_at,
    next_opened_by,
    coalesce(closure_input ->> 'opening_note', ''),
    next_closed_at,
    next_closed_by,
    coalesce(closure_input ->> 'notes', ''),
    saved_closure.id
  )
  on conflict (id) do update
  set store_id = excluded.store_id,
      status = 'closed',
      business_date = excluded.business_date,
      opened_at = excluded.opened_at,
      opened_by = excluded.opened_by,
      closed_at = excluded.closed_at,
      closed_by = excluded.closed_by,
      closing_note = excluded.closing_note,
      closure_id = excluded.closure_id;

  perform public.record_server_audit_event(
    'cash_day_closed',
    'report',
    saved_closure.id,
    saved_closure.business_date::text,
    jsonb_build_object(
      'business_date', saved_closure.business_date,
      'store_id', saved_closure.store_id,
      'expected_total', saved_closure.expected_total,
      'counted_total', saved_closure.counted_total,
      'difference', saved_closure.difference,
      'difference_reason', saved_closure.difference_reason,
      'shift_id', saved_closure.shift_id,
      'snapshot_orders', coalesce(jsonb_array_length(saved_closure.snapshot -> 'orders'), 0)
    ),
    case when saved_closure.difference <> 0 then 'high' else 'normal' end
  );

  return saved_closure;
end;
$$;

create or replace view public.catalog_products as
select
  id,
  name,
  description,
  price,
  old_price,
  rating,
  sold_count,
  stock,
  min_stock,
  category_id,
  image_url,
  unit,
  tag,
  active,
  store_id
from public.products
where active = true;

drop function if exists public.get_customer_order_status(text, text);
create or replace function public.get_customer_order_status(
  order_id_input text,
  phone_input text
)
returns table (
  id text,
  store_id text,
  created_at timestamptz,
  client_created_at timestamptz,
  customer_name text,
  customer_phone text,
  customer_address text,
  address_reference text,
  delivery_zone_id text,
  delivery_window text,
  note text,
  delivery_method text,
  payment_method text,
  payment_timing text,
  payment_status text,
  payment_operation_number text,
  payment_proof_image_url text,
  payment_proof_submitted_at timestamptz,
  status text,
  subtotal numeric,
  discount_amount numeric,
  delivery_fee numeric,
  total numeric,
  items jsonb
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.assert_rpc_rate_limit(
    'get_customer_order_status',
    public.get_rpc_rate_limit_subject(regexp_replace(coalesce(phone_input, ''), '\D', '', 'g')),
    30,
    60
  );

  return query
  select
    orders.id,
    orders.store_id,
    orders.created_at,
    orders.client_created_at,
    orders.customer_name,
    orders.customer_phone,
    orders.customer_address,
    orders.address_reference,
    orders.delivery_zone_id,
    orders.delivery_window,
    orders.note,
    orders.delivery_method,
    orders.payment_method,
    orders.payment_timing,
    orders.payment_status,
    orders.payment_operation_number,
    orders.payment_proof_image_url,
    orders.payment_proof_submitted_at,
    orders.status,
    orders.subtotal,
    orders.discount_amount,
    orders.delivery_fee,
    orders.total,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'product_id', order_items.product_id,
          'product_name', order_items.product_name,
          'quantity', order_items.quantity,
          'price', order_items.price
        )
        order by order_items.id
      ) filter (where order_items.id is not null),
      '[]'::jsonb
    ) as items
  from public.orders
  left join public.order_items on order_items.order_id = orders.id
  where orders.id = order_id_input
    and regexp_replace(orders.customer_phone, '\D', '', 'g') = regexp_replace(phone_input, '\D', '', 'g')
  group by orders.id;
end;
$$;

grant execute on function public.get_customer_order_status(text, text) to anon, authenticated;

drop function if exists public.create_customer_order(jsonb);
create or replace function public.create_customer_order(order_input jsonb)
returns table (
  id text,
  store_id text,
  created_at timestamptz,
  client_created_at timestamptz,
  customer_name text,
  customer_phone text,
  customer_address text,
  address_reference text,
  delivery_zone_id text,
  delivery_window text,
  note text,
  delivery_method text,
  payment_method text,
  payment_timing text,
  payment_status text,
  payment_operation_number text,
  payment_proof_image_url text,
  payment_proof_submitted_at timestamptz,
  status text,
  total numeric,
  subtotal numeric,
  discount_amount numeric,
  delivery_fee numeric,
  items jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  coupon_active boolean := false;
  coupon_discount numeric(10, 2) := 0;
  coupon_min_amount numeric(10, 2) := 0;
  coupon_settings jsonb := '{}'::jsonb;
  expected_delivery_fee numeric(10, 2) := 0;
  item_count integer := 0;
  matched_count integer := 0;
  next_order_id text := nullif(order_input ->> 'id', '');
  order_subtotal numeric(10, 2) := 0;
  order_total numeric(10, 2) := 0;
  requested_store_id text := public.normalize_store_id(order_input ->> 'store_id');
  requested_delivery_method text := coalesce(order_input ->> 'delivery_method', '');
  requested_delivery_fee numeric(10, 2) := greatest(coalesce(nullif(order_input ->> 'delivery_fee', '')::numeric, 0), 0);
  requested_delivery_zone_id text := nullif(trim(coalesce(order_input ->> 'delivery_zone_id', '')), '');
  requested_delivery_window text := coalesce(nullif(trim(coalesce(order_input ->> 'delivery_window', '')), ''), 'Lo antes posible');
  requested_payment_timing text := coalesce(nullif(trim(coalesce(order_input ->> 'payment_timing', '')), ''), 'onDelivery');
  requested_payment_status text := coalesce(nullif(trim(coalesce(order_input ->> 'payment_status', '')), ''), 'pending');
  requested_payment_operation_number text := nullif(trim(coalesce(order_input ->> 'payment_operation_number', '')), '');
  requested_payment_proof_image_url text := nullif(trim(coalesce(order_input ->> 'payment_proof_image_url', '')), '');
  requested_payment_proof_submitted_at timestamptz := nullif(order_input ->> 'payment_proof_submitted_at', '')::timestamptz;
  requested_coupon_code text := nullif(upper(trim(coalesce(order_input ->> 'coupon_code', ''))), '');
  requested_discount numeric(10, 2) := greatest(coalesce(nullif(order_input ->> 'discount_amount', '')::numeric, 0), 0);
  stored_coupon_code text := '';
begin
  perform public.assert_rpc_rate_limit(
    'create_customer_order',
    public.get_rpc_rate_limit_subject(regexp_replace(coalesce(order_input ->> 'customer_phone', ''), '\D', '', 'g')),
    8,
    60
  );

  if next_order_id is not null and exists (select 1 from public.orders where orders.id = next_order_id) then
    return query
    select
      orders.id,
      orders.store_id,
      orders.created_at,
      orders.client_created_at,
      orders.customer_name,
      orders.customer_phone,
      orders.customer_address,
      orders.address_reference,
      orders.delivery_zone_id,
      orders.delivery_window,
      orders.note,
      orders.delivery_method,
      orders.payment_method,
      orders.payment_timing,
      orders.payment_status,
      orders.payment_operation_number,
      orders.payment_proof_image_url,
      orders.payment_proof_submitted_at,
      orders.status,
      orders.total,
      orders.subtotal,
      orders.discount_amount,
      orders.delivery_fee,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'product_id', order_items.product_id,
            'product_name', order_items.product_name,
            'quantity', order_items.quantity,
            'price', order_items.price
          )
          order by order_items.id
        ) filter (where order_items.id is not null),
        '[]'::jsonb
      ) as items
    from public.orders
    left join public.order_items on order_items.order_id = orders.id
    where orders.id = next_order_id
      and regexp_replace(orders.customer_phone, '\D', '', 'g') = regexp_replace(coalesce(order_input ->> 'customer_phone', ''), '\D', '', 'g')
      and orders.store_id = requested_store_id
    group by orders.id;

    if found then
      return;
    end if;

    raise exception 'duplicate_order_id';
  end if;

  if next_order_id is null then
    next_order_id := 'MYD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  end if;

  if length(trim(coalesce(order_input ->> 'customer_name', ''))) < 2 then
    raise exception 'invalid_customer_name';
  end if;

  if length(regexp_replace(coalesce(order_input ->> 'customer_phone', ''), '\D', '', 'g')) < 9 then
    raise exception 'invalid_customer_phone';
  end if;

  if requested_delivery_method not in ('delivery', 'pickup') then
    raise exception 'invalid_delivery_method';
  end if;

  if requested_delivery_method = 'delivery' then
    requested_delivery_zone_id := coalesce(requested_delivery_zone_id, 'standard');

    if requested_delivery_zone_id not in ('near', 'standard', 'extended') then
      raise exception 'invalid_delivery_zone';
    end if;
  else
    requested_delivery_zone_id := 'pickup';
  end if;

  if coalesce(order_input ->> 'payment_method', '') not in ('Efectivo', 'Yape', 'Plin') then
    raise exception 'invalid_payment_method';
  end if;

  if requested_payment_timing not in ('now', 'onDelivery') then
    raise exception 'invalid_payment_timing';
  end if;

  if requested_payment_status <> 'pending' then
    raise exception 'invalid_payment_status';
  end if;

  with input_items as (
    select
      item.product_id,
      sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(coalesce(order_input -> 'items', '[]'::jsonb)) as item(product_id text, quantity integer)
    where item.product_id is not null
      and item.quantity > 0
    group by item.product_id
  )
  select count(*) into item_count
  from input_items;

  if item_count = 0 then
    raise exception 'invalid_order_items';
  end if;

  with input_items as (
    select
      item.product_id,
      sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(coalesce(order_input -> 'items', '[]'::jsonb)) as item(product_id text, quantity integer)
    where item.product_id is not null
      and item.quantity > 0
    group by item.product_id
  ),
  priced_items as (
    select
      products.id,
      products.price,
      input_items.quantity
    from input_items
    join public.products on products.id = input_items.product_id
    where products.active = true
      and products.store_id = requested_store_id
  )
  select count(*), coalesce(sum(price * quantity), 0)
  into matched_count, order_subtotal
  from priced_items;

  if matched_count <> item_count then
    raise exception 'invalid_product';
  end if;

  if requested_discount > 0 or requested_coupon_code is not null then
    select promotion_settings.coupon
    into coupon_settings
    from public.promotion_settings
    where promotion_settings.id = 'main';

    coupon_active := coalesce((coupon_settings ->> 'active')::boolean, false);
    coupon_discount := coalesce((coupon_settings ->> 'discountAmount')::numeric, 0);
    coupon_min_amount := coalesce((coupon_settings ->> 'minAmount')::numeric, 0);
    stored_coupon_code := upper(trim(coalesce(coupon_settings ->> 'code', '')));

    if
      not coupon_active or
      requested_coupon_code is null or
      requested_coupon_code <> stored_coupon_code or
      order_subtotal < coupon_min_amount
    then
      raise exception 'invalid_discount';
    end if;

    requested_discount := least(coupon_discount, order_subtotal);
  else
    requested_discount := 0;
  end if;

  if requested_delivery_method = 'delivery' then
    expected_delivery_fee := case requested_delivery_zone_id
      when 'near' then case when greatest(order_subtotal - requested_discount, 0) >= 70 then 0 else 3 end
      when 'standard' then case when greatest(order_subtotal - requested_discount, 0) >= 95 then 0 else 5 end
      when 'extended' then case when greatest(order_subtotal - requested_discount, 0) >= 140 then 0 else 8 end
      else 5
    end;
  else
    expected_delivery_fee := 0;
  end if;

  requested_delivery_fee := expected_delivery_fee;

  order_total := greatest(order_subtotal - requested_discount + requested_delivery_fee, 0);

  insert into public.orders (
    id,
    store_id,
    client_created_at,
    customer_name,
    customer_phone,
    customer_address,
    address_reference,
    delivery_zone_id,
    delivery_window,
    note,
    delivery_method,
    payment_method,
    payment_timing,
    payment_status,
    payment_operation_number,
    payment_proof_image_url,
    payment_proof_submitted_at,
    subtotal,
    discount_amount,
    delivery_fee,
    total,
    status
  )
  values (
    next_order_id,
    requested_store_id,
    coalesce(nullif(order_input ->> 'created_at', '')::timestamptz, now()),
    trim(order_input ->> 'customer_name'),
    trim(order_input ->> 'customer_phone'),
    trim(coalesce(order_input ->> 'customer_address', '')),
    trim(coalesce(order_input ->> 'address_reference', '')),
    requested_delivery_zone_id,
    requested_delivery_window,
    nullif(trim(coalesce(order_input ->> 'note', '')), ''),
    requested_delivery_method,
    order_input ->> 'payment_method',
    requested_payment_timing,
    requested_payment_status,
    requested_payment_operation_number,
    requested_payment_proof_image_url,
    case
      when requested_payment_operation_number is not null or requested_payment_proof_image_url is not null
        then coalesce(requested_payment_proof_submitted_at, now())
      else null
    end,
    order_subtotal,
    requested_discount,
    requested_delivery_fee,
    order_total,
    'pending'
  );

  with input_items as (
    select
      item.product_id,
      sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(coalesce(order_input -> 'items', '[]'::jsonb)) as item(product_id text, quantity integer)
    where item.product_id is not null
      and item.quantity > 0
    group by item.product_id
  )
  insert into public.order_items (
    order_id,
    product_id,
    product_name,
    quantity,
    price
  )
  select
    next_order_id,
    products.id,
    products.name,
    input_items.quantity,
    products.price
  from input_items
  join public.products on products.id = input_items.product_id
  where products.active = true
    and products.store_id = requested_store_id;

  return query
  select
    orders.id,
    orders.store_id,
    orders.created_at,
    orders.client_created_at,
    orders.customer_name,
    orders.customer_phone,
    orders.customer_address,
    orders.address_reference,
    orders.delivery_zone_id,
    orders.delivery_window,
    orders.note,
    orders.delivery_method,
    orders.payment_method,
    orders.payment_timing,
    orders.payment_status,
    orders.payment_operation_number,
    orders.payment_proof_image_url,
    orders.payment_proof_submitted_at,
    orders.status,
    orders.total,
    orders.subtotal,
    orders.discount_amount,
    orders.delivery_fee,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'product_id', order_items.product_id,
          'product_name', order_items.product_name,
          'quantity', order_items.quantity,
          'price', order_items.price
        )
        order by order_items.id
      ) filter (where order_items.id is not null),
      '[]'::jsonb
    ) as items
  from public.orders
  left join public.order_items on order_items.order_id = orders.id
  where orders.id = next_order_id
  group by orders.id;
end;
$$;

grant execute on function public.create_customer_order(jsonb) to anon, authenticated;

create table if not exists public.digital_payment_ledger (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  method text not null check (method in ('Yape', 'Plin')),
  expected_amount numeric(10, 2) not null default 0 check (expected_amount >= 0),
  received_amount numeric(10, 2) not null default 0 check (received_amount >= 0),
  refund_amount numeric(10, 2) not null default 0 check (refund_amount >= 0),
  operation_number text,
  proof_path text,
  status text not null default 'pending' check (status in ('pending', 'review_required', 'approved', 'rejected', 'refunded')),
  reconciliation_day date not null,
  submitted_at timestamptz,
  reviewed_by text,
  reviewed_at timestamptz,
  issues jsonb not null default '[]'::jsonb,
  audit_trail jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists digital_payment_ledger_operation_unique_idx
on public.digital_payment_ledger(store_id, method, lower(trim(operation_number)))
where operation_number is not null and trim(operation_number) <> '';

create unique index if not exists digital_payment_ledger_proof_unique_idx
on public.digital_payment_ledger(store_id, lower(trim(proof_path)))
where proof_path is not null and trim(proof_path) <> '';

create index if not exists products_store_active_idx on public.products(store_id, active);
create index if not exists products_store_category_idx on public.products(store_id, category_id);
create index if not exists orders_store_created_at_idx on public.orders(store_id, created_at desc);
create index if not exists orders_store_status_idx on public.orders(store_id, status);
create index if not exists orders_store_payment_idx on public.orders(store_id, payment_method, payment_status);
create index if not exists admin_users_store_role_idx on public.admin_users(store_id, role);
create index if not exists stock_movements_store_created_at_idx on public.stock_movements(store_id, created_at desc);
create index if not exists cash_shifts_store_business_date_idx on public.cash_shifts(store_id, business_date, status);
create index if not exists digital_payment_ledger_store_day_idx on public.digital_payment_ledger(store_id, reconciliation_day desc);
create index if not exists digital_payment_ledger_order_id_idx on public.digital_payment_ledger(order_id);
create index if not exists digital_payment_ledger_status_idx on public.digital_payment_ledger(store_id, status);

drop trigger if exists stores_set_updated_at on public.stores;
create trigger stores_set_updated_at
before update on public.stores
for each row
execute function public.set_updated_at();

drop trigger if exists digital_payment_ledger_set_updated_at on public.digital_payment_ledger;
create trigger digital_payment_ledger_set_updated_at
before update on public.digital_payment_ledger
for each row
execute function public.set_updated_at();

alter table public.stores enable row level security;
alter table public.digital_payment_ledger enable row level security;

grant select on public.stores to anon, authenticated;
grant select, insert, update on public.digital_payment_ledger to authenticated;

drop policy if exists "Stores are readable" on public.stores;
create policy "Stores are readable"
on public.stores for select
to anon, authenticated
using (status = 'active' or public.has_admin_role(array['owner']));

drop policy if exists "Owners can manage stores" on public.stores;
create policy "Owners can manage stores"
on public.stores for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

drop policy if exists "Payment operators can read digital ledger" on public.digital_payment_ledger;
create policy "Payment operators can read digital ledger"
on public.digital_payment_ledger for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Payment operators can insert digital ledger" on public.digital_payment_ledger;
create policy "Payment operators can insert digital ledger"
on public.digital_payment_ledger for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller', 'cashier']));

drop policy if exists "Payment operators can update digital ledger" on public.digital_payment_ledger;
create policy "Payment operators can update digital ledger"
on public.digital_payment_ledger for update
to authenticated
using (public.has_admin_role(array['owner', 'cashier', 'accountant']))
with check (public.has_admin_role(array['owner', 'cashier', 'accountant']));

drop trigger if exists digital_payment_ledger_admin_audit on public.digital_payment_ledger;
create trigger digital_payment_ledger_admin_audit
after insert or update or delete on public.digital_payment_ledger
for each row
execute function public.record_admin_table_audit_event();

insert into public.schema_migrations (version, name, source)
values ('034', 'multi_store_and_digital_payment_ledger', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
