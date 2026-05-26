alter table public.orders
add column if not exists payment_status text not null default 'pending'
check (payment_status in ('pending', 'verified', 'rejected', 'refunded'));

update public.orders
set payment_status = 'pending'
where payment_status is null;

create or replace function public.apply_order_item_inventory()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.product_id is null then
    return new;
  end if;

  update public.products
  set stock = stock - new.quantity,
      sold_count = sold_count + new.quantity,
      updated_at = now()
  where id = new.product_id
    and stock >= new.quantity;

  if not found then
    raise exception 'not_enough_stock';
  end if;

  insert into public.stock_movements (
    product_id,
    product_name,
    quantity,
    previous_stock,
    next_stock,
    movement_type,
    reason
  )
  select
    new.product_id,
    new.product_name,
    -new.quantity,
    products.stock + new.quantity,
    products.stock,
    'sale',
    'Stock reservado ' || new.order_id
  from public.products
  where products.id = new.product_id;

  return new;
end;
$$;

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

grant execute on function public.get_customer_order_status(text, text) to anon, authenticated;
grant execute on function public.create_customer_order(jsonb) to anon, authenticated;
