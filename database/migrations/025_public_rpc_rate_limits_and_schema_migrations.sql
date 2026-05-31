create table if not exists public.rpc_rate_limits (
  bucket text not null,
  subject_hash text not null,
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  last_seen_at timestamptz not null default now(),
  primary key (bucket, subject_hash, window_start)
);

create table if not exists public.schema_migrations (
  version text primary key check (version ~ '^[0-9]{3}$'),
  name text not null,
  checksum text,
  source text not null default 'migration' check (source in ('bootstrap', 'migration', 'manual')),
  applied_at timestamptz not null default now()
);

create index if not exists rpc_rate_limits_last_seen_at_idx on public.rpc_rate_limits(last_seen_at);
create index if not exists rpc_rate_limits_bucket_window_idx on public.rpc_rate_limits(bucket, window_start desc);
create index if not exists schema_migrations_applied_at_idx on public.schema_migrations(applied_at desc);

alter table public.rpc_rate_limits enable row level security;
alter table public.schema_migrations enable row level security;

create or replace function public.get_rpc_rate_limit_subject(fallback_input text default '')
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  raw_headers text := current_setting('request.headers', true);
  headers jsonb := '{}'::jsonb;
  client_subject text := null;
  forwarded_for text := null;
  real_ip text := null;
  fallback_subject text := nullif(trim(coalesce(fallback_input, '')), '');
begin
  if nullif(raw_headers, '') is not null then
    begin
      headers := raw_headers::jsonb;
    exception
      when others then
        headers := '{}'::jsonb;
    end;
  end if;

  client_subject := nullif(trim(coalesce(
    headers ->> 'x-appmayda-client-id',
    headers ->> 'X-AppMayda-Client-Id',
    headers ->> 'x-device-id',
    headers ->> 'X-Device-Id',
    ''
  )), '');
  forwarded_for := nullif(trim(split_part(coalesce(
    headers ->> 'x-forwarded-for',
    headers ->> 'X-Forwarded-For',
    ''
  ), ',', 1)), '');
  real_ip := nullif(trim(coalesce(
    headers ->> 'cf-connecting-ip',
    headers ->> 'CF-Connecting-IP',
    headers ->> 'x-real-ip',
    headers ->> 'X-Real-IP',
    ''
  )), '');

  return coalesce(client_subject, forwarded_for, real_ip, fallback_subject, 'anonymous');
end;
$$;

create or replace function public.assert_rpc_rate_limit(
  bucket_input text,
  subject_input text,
  max_requests integer default 20,
  window_seconds integer default 60
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  effective_bucket text := regexp_replace(lower(coalesce(nullif(trim(bucket_input), ''), 'rpc')), '[^a-z0-9_.:-]+', '-', 'g');
  effective_max_requests integer := greatest(coalesce(max_requests, 1), 1);
  effective_window_seconds integer := greatest(coalesce(window_seconds, 60), 1);
  effective_subject text := lower(coalesce(nullif(trim(subject_input), ''), 'anonymous'));
  request_window_start timestamptz := to_timestamp(
    floor(extract(epoch from now()) / effective_window_seconds) * effective_window_seconds
  );
  subject_hash_value text := encode(digest(effective_bucket || ':' || effective_subject, 'sha256'), 'hex');
  next_count integer := 0;
begin
  insert into public.rpc_rate_limits (
    bucket,
    subject_hash,
    window_start,
    request_count,
    last_seen_at
  )
  values (
    effective_bucket,
    subject_hash_value,
    request_window_start,
    1,
    now()
  )
  on conflict (bucket, subject_hash, window_start) do update
  set request_count = public.rpc_rate_limits.request_count + 1,
      last_seen_at = now()
  returning request_count into next_count;

  if next_count > effective_max_requests then
    raise exception 'rpc_rate_limit_exceeded'
      using detail = effective_bucket,
            hint = 'Wait before retrying this public action.';
  end if;

  if random() < 0.01 then
    delete from public.rpc_rate_limits
    where last_seen_at < now() - interval '24 hours';
  end if;
end;
$$;

create or replace function public.get_customer_order_status(
  order_id_input text,
  phone_input text
)
returns table (
  id text,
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

create or replace function public.create_customer_order(order_input jsonb)
returns table (
  id text,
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
  where products.active = true;

  return query
  select
    orders.id,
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

create or replace function public.attach_customer_payment_proof(
  order_id_input text,
  phone_input text,
  payment_proof_image_url_input text,
  payment_proof_submitted_at_input timestamptz default now()
)
returns table (
  id text,
  payment_proof_image_url text,
  payment_proof_submitted_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_path text := nullif(trim(coalesce(payment_proof_image_url_input, '')), '');
  safe_order_path text := '';
  target_order public.orders%rowtype;
begin
  perform public.assert_rpc_rate_limit(
    'attach_customer_payment_proof',
    public.get_rpc_rate_limit_subject(regexp_replace(coalesce(phone_input, ''), '\D', '', 'g')),
    12,
    60
  );

  perform set_config('appmayda.admin_rpc', 'true', true);

  if normalized_path is null then
    raise exception 'invalid_payment_proof_path';
  end if;

  if normalized_path like '/%'
    or normalized_path like '%://%'
    or position('/' in normalized_path) = 0
    or normalized_path !~ '^[a-zA-Z0-9._~!$&''()*+,;=:@/-]+$' then
    raise exception 'invalid_payment_proof_path';
  end if;

  select *
  into target_order
  from public.orders
  where orders.id = trim(coalesce(order_id_input, ''))
    and regexp_replace(orders.customer_phone, '\D', '', 'g') = regexp_replace(coalesce(phone_input, ''), '\D', '', 'g')
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  if target_order.payment_method = 'Efectivo' then
    raise exception 'payment_proof_not_required';
  end if;

  safe_order_path := substr(regexp_replace(target_order.id, '[^a-zA-Z0-9_-]', '-', 'g'), 1, 80);

  if split_part(normalized_path, '/', 1) <> safe_order_path then
    raise exception 'payment_proof_order_mismatch';
  end if;

  if target_order.payment_proof_image_url is not null
    and target_order.payment_proof_image_url <> normalized_path then
    raise exception 'payment_proof_already_attached';
  end if;

  return query
  update public.orders
  set payment_proof_image_url = normalized_path,
      payment_proof_submitted_at = coalesce(payment_proof_submitted_at_input, target_order.payment_proof_submitted_at, now())
  where orders.id = target_order.id
  returning orders.id, orders.payment_proof_image_url, orders.payment_proof_submitted_at;
end;
$$;

revoke all on function public.get_rpc_rate_limit_subject(text) from public;
revoke all on function public.assert_rpc_rate_limit(text, text, integer, integer) from public;

grant execute on function public.get_customer_order_status(text, text) to anon, authenticated;
grant execute on function public.create_customer_order(jsonb) to anon, authenticated;
grant execute on function public.attach_customer_payment_proof(text, text, text, timestamptz) to anon, authenticated;
grant select, delete on public.rpc_rate_limits to authenticated;
grant select on public.schema_migrations to authenticated;

drop policy if exists "Owners can read rpc rate limits" on public.rpc_rate_limits;
create policy "Owners can read rpc rate limits"
on public.rpc_rate_limits for select
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Owners can prune rpc rate limits" on public.rpc_rate_limits;
create policy "Owners can prune rpc rate limits"
on public.rpc_rate_limits for delete
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Owners can read schema migrations" on public.schema_migrations;
create policy "Owners can read schema migrations"
on public.schema_migrations for select
to authenticated
using (public.has_admin_role(array['owner']));

insert into public.schema_migrations (version, name, source)
values
  ('001', 'catalog_security', 'migration'),
  ('002', 'timestamps_and_order_status_rules', 'migration'),
  ('003', 'customer_order_coupon_validation', 'migration'),
  ('004', 'admin_operations_foundation', 'migration'),
  ('005', 'admin_realtime', 'migration'),
  ('006', 'harden_admin_roles_and_outbox', 'migration'),
  ('007', 'inventory_consistency_and_diagnostics', 'migration'),
  ('008', 'advanced_admin_security', 'migration'),
  ('009', 'customer_order_client_created_at', 'migration'),
  ('010', 'order_status_history', 'migration'),
  ('011', 'server_audit_events', 'migration'),
  ('012', 'admin_rpc_idempotency', 'migration'),
  ('013', 'cash_snapshot_and_courier_history', 'migration'),
  ('014', 'stock_reservation_and_payment_status', 'migration'),
  ('015', 'payment_proofs_and_history', 'migration'),
  ('016', 'payment_proof_retry_and_operation_dedupe', 'migration'),
  ('017', 'private_payment_proofs', 'migration'),
  ('018', 'admin_audit_and_rls_hardening', 'migration'),
  ('019', 'backup_runs_and_error_observability', 'migration'),
  ('020', 'payment_review_status', 'migration'),
  ('021', 'privacy_retention_cleanup', 'migration'),
  ('022', 'operational_notifications_and_cash_shifts', 'migration'),
  ('023', 'customer_payment_proof_attach_rpc', 'migration'),
  ('024', 'orphan_payment_proof_retention', 'migration'),
  ('025', 'public_rpc_rate_limits_and_schema_migrations', 'migration')
on conflict (version) do update
set name = excluded.name;
