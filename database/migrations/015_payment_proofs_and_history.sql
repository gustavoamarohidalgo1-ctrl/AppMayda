-- Add customer payment proofs and server-side payment status history.

alter table public.orders
add column if not exists payment_operation_number text;

alter table public.orders
add column if not exists payment_proof_image_url text;

alter table public.orders
add column if not exists payment_proof_submitted_at timestamptz;

create table if not exists public.order_payment_history (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  previous_payment_status text check (previous_payment_status is null or previous_payment_status in ('pending', 'verified', 'rejected', 'refunded')),
  next_payment_status text not null check (next_payment_status in ('pending', 'verified', 'rejected', 'refunded')),
  actor_email text not null default '',
  note text not null default '',
  source text not null default 'payment_changed',
  changed_at timestamptz not null default now()
);

create index if not exists order_payment_history_order_id_idx on public.order_payment_history(order_id, changed_at desc);
create index if not exists order_payment_history_changed_at_idx on public.order_payment_history(changed_at desc);

alter table public.order_payment_history enable row level security;

drop policy if exists "Order operators can read payment history" on public.order_payment_history;
create policy "Order operators can read payment history"
on public.order_payment_history for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'courier']));

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    values (
      'payment-proofs',
      'payment-proofs',
      true,
      5242880,
      array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']::text[]
    )
    on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;
  end if;

  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Customers can upload payment proofs" on storage.objects';
    execute 'create policy "Customers can upload payment proofs" on storage.objects for insert to anon, authenticated with check (bucket_id = ''payment-proofs'')';
    execute 'drop policy if exists "Payment proofs are readable" on storage.objects';
    execute 'create policy "Payment proofs are readable" on storage.objects for select to anon, authenticated using (bucket_id = ''payment-proofs'')';
  end if;
end $$;

drop function if exists public.get_customer_order_status(text, text);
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
language sql
stable
security definer
set search_path = public
as $$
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
$$;

drop function if exists public.create_customer_order(jsonb);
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

create or replace function public.change_order_payment_status(
  order_id_input text,
  payment_status_input text,
  note_input text default '',
  client_action_id_input text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  next_note text := nullif(trim(coalesce(note_input, '')), '');
  target_order public.orders%rowtype;
  updated_order public.orders%rowtype;
begin
  if payment_status_input not in ('pending', 'verified', 'rejected', 'refunded') then
    raise exception 'invalid_payment_status';
  end if;

  if not public.has_admin_role(array['owner', 'seller']) then
    raise exception 'insufficient_admin_role';
  end if;

  select *
  into target_order
  from public.orders
  where id = order_id_input
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  if target_order.payment_status = payment_status_input then
    return target_order;
  end if;

  if not public.claim_admin_rpc_action(
    client_action_id_input,
    'order_payment_status_changed',
    'order',
    order_id_input
  ) then
    return target_order;
  end if;

  update public.orders
  set payment_status = payment_status_input
  where id = order_id_input
  returning * into updated_order;

  insert into public.order_payment_history (
    order_id,
    previous_payment_status,
    next_payment_status,
    actor_email,
    note,
    source,
    changed_at
  )
  values (
    order_id_input,
    target_order.payment_status,
    payment_status_input,
    coalesce(nullif(auth.jwt() ->> 'email', ''), auth.uid()::text, 'system'),
    coalesce(next_note, ''),
    'admin_rpc',
    now()
  );

  perform public.record_server_audit_event(
    'order_payment_status_changed',
    'order',
    order_id_input,
    target_order.payment_status || ' -> ' || payment_status_input,
    jsonb_build_object(
      'previous_payment_status', target_order.payment_status,
      'next_payment_status', payment_status_input,
      'note', next_note
    ),
    case when payment_status_input in ('rejected', 'refunded') then 'high' else 'normal' end
  );

  return updated_order;
end;
$$;

grant execute on function public.get_customer_order_status(text, text) to anon, authenticated;
grant execute on function public.create_customer_order(jsonb) to anon, authenticated;
grant execute on function public.change_order_payment_status(text, text, text, text) to authenticated;

alter table if exists public.order_payment_history replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.order_payment_history;
    exception
      when duplicate_object then null;
    end;
  end if;
end $$;
