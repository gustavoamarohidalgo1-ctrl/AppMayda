-- Make critical admin RPCs idempotent across offline retries.

create table if not exists public.admin_rpc_action_receipts (
  client_action_id text primary key,
  action text not null,
  actor_email text not null default '',
  entity_type text not null,
  entity_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_rpc_action_receipts_created_at_idx on public.admin_rpc_action_receipts(created_at desc);
create index if not exists admin_rpc_action_receipts_entity_idx on public.admin_rpc_action_receipts(entity_type, entity_id);

alter table public.admin_rpc_action_receipts enable row level security;

create or replace function public.claim_admin_rpc_action(
  client_action_id_input text,
  action_input text,
  entity_type_input text,
  entity_id_input text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_action public.admin_rpc_action_receipts%rowtype;
  normalized_client_action_id text := nullif(trim(coalesce(client_action_id_input, '')), '');
begin
  if normalized_client_action_id is null then
    return true;
  end if;

  begin
    insert into public.admin_rpc_action_receipts (
      client_action_id,
      action,
      actor_email,
      entity_type,
      entity_id
    )
    values (
      normalized_client_action_id,
      action_input,
      coalesce(nullif(auth.jwt() ->> 'email', ''), 'server'),
      entity_type_input,
      entity_id_input
    );

    return true;
  exception
    when unique_violation then
      select *
      into existing_action
      from public.admin_rpc_action_receipts
      where client_action_id = normalized_client_action_id;
  end;

  if existing_action.action = action_input
    and existing_action.entity_type = entity_type_input
    and existing_action.entity_id = entity_id_input then
    return false;
  end if;

  raise exception 'client_action_id_conflict';
end;
$$;

revoke all on function public.claim_admin_rpc_action(text, text, text, text) from public;

drop function if exists public.cancel_order(text);
drop function if exists public.change_order_status(text, text);
drop function if exists public.assign_courier(text, text);
drop function if exists public.adjust_stock(text, integer, text);

create or replace function public.change_order_status(
  order_id_input text,
  status_input text,
  client_action_id_input text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order public.orders%rowtype;
  updated_order public.orders%rowtype;
begin
  if status_input not in ('pending', 'confirmed', 'ready', 'delivered', 'cancelled') then
    raise exception 'invalid_order_status';
  end if;

  if status_input = 'delivered' then
    if not public.has_admin_role(array['owner', 'seller', 'courier']) then
      raise exception 'insufficient_admin_role';
    end if;
  elsif not public.has_admin_role(array['owner', 'seller']) then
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

  if target_order.status = status_input then
    return target_order;
  end if;

  if not public.claim_admin_rpc_action(
    client_action_id_input,
    'order_status_changed',
    'order',
    order_id_input
  ) then
    return target_order;
  end if;

  update public.orders
  set status = status_input
  where id = order_id_input
  returning * into updated_order;

  perform public.record_server_audit_event(
    'order_status_changed',
    'order',
    order_id_input,
    target_order.status || ' -> ' || status_input,
    jsonb_build_object(
      'previous_status', target_order.status,
      'next_status', status_input
    ),
    case when status_input = 'cancelled' then 'high' else 'normal' end
  );

  return updated_order;
end;
$$;

create or replace function public.cancel_order(
  order_id_input text,
  client_action_id_input text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.change_order_status(order_id_input, 'cancelled', client_action_id_input);
end;
$$;

create or replace function public.assign_courier(
  order_id_input text,
  courier_email_input text,
  client_action_id_input text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  next_courier_email text := nullif(trim(coalesce(courier_email_input, '')), '');
  target_order public.orders%rowtype;
  updated_order public.orders%rowtype;
begin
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

  if target_order.courier_email is not distinct from next_courier_email then
    return target_order;
  end if;

  if not public.claim_admin_rpc_action(
    client_action_id_input,
    'order_courier_assigned',
    'order',
    order_id_input
  ) then
    return target_order;
  end if;

  update public.orders
  set courier_email = next_courier_email
  where id = order_id_input
  returning * into updated_order;

  perform public.record_server_audit_event(
    'order_courier_assigned',
    'order',
    order_id_input,
    coalesce(next_courier_email, 'Sin repartidor'),
    jsonb_build_object(
      'previous_courier_email', target_order.courier_email,
      'next_courier_email', next_courier_email
    ),
    'normal'
  );

  return updated_order;
end;
$$;

create or replace function public.adjust_stock(
  product_id_input text,
  quantity_delta integer,
  reason_input text,
  client_action_id_input text default null
)
returns public.products
language plpgsql
security definer
set search_path = public
as $$
declare
  next_stock integer := 0;
  real_quantity integer := 0;
  target_product public.products%rowtype;
  updated_product public.products%rowtype;
begin
  if not public.has_admin_permission('product.stock.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  if quantity_delta = 0 then
    raise exception 'invalid_stock_delta';
  end if;

  select *
  into target_product
  from public.products
  where id = product_id_input
  for update;

  if not found then
    raise exception 'product_not_found';
  end if;

  if not public.claim_admin_rpc_action(
    client_action_id_input,
    'stock_adjusted',
    'stock',
    product_id_input
  ) then
    return target_product;
  end if;

  next_stock := greatest(target_product.stock + quantity_delta, 0);
  real_quantity := next_stock - target_product.stock;

  if real_quantity = 0 then
    return target_product;
  end if;

  update public.products
  set stock = next_stock,
      updated_at = now()
  where id = product_id_input
  returning * into updated_product;

  insert into public.stock_movements (
    product_id,
    product_name,
    quantity,
    previous_stock,
    next_stock,
    movement_type,
    reason
  )
  values (
    target_product.id,
    target_product.name,
    real_quantity,
    target_product.stock,
    next_stock,
    case when real_quantity > 0 then 'entry' else 'adjustment' end,
    coalesce(nullif(trim(reason_input), ''), 'Ajuste admin')
  );

  perform public.record_server_audit_event(
    'stock_adjusted',
    'stock',
    target_product.id,
    coalesce(nullif(trim(reason_input), ''), 'Ajuste admin'),
    jsonb_build_object(
      'product_name', target_product.name,
      'quantity_delta', real_quantity,
      'previous_stock', target_product.stock,
      'next_stock', next_stock
    ),
    case when real_quantity < 0 then 'high' else 'normal' end
  );

  return updated_product;
end;
$$;

create or replace function public.close_cash_day(closure_input jsonb)
returns public.cash_closures
language plpgsql
security definer
set search_path = public
as $$
declare
  next_business_date date := coalesce(nullif(closure_input ->> 'business_date', '')::date, current_date);
  next_closure_id text := 'cash-' || next_business_date::text;
  saved_closure public.cash_closures%rowtype;
begin
  if not public.has_admin_role(array['owner']) then
    raise exception 'insufficient_admin_role';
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
    business_date,
    expected_total,
    counted_total,
    difference,
    payments,
    notes,
    closed_by,
    closed_at
  )
  values (
    next_closure_id,
    next_business_date,
    greatest(coalesce((closure_input ->> 'expected_total')::numeric, 0), 0),
    greatest(coalesce((closure_input ->> 'counted_total')::numeric, 0), 0),
    coalesce((closure_input ->> 'difference')::numeric, 0),
    coalesce(closure_input -> 'payments', '[]'::jsonb),
    coalesce(closure_input ->> 'notes', ''),
    auth.jwt() ->> 'email',
    coalesce(nullif(closure_input ->> 'closed_at', '')::timestamptz, now())
  )
  on conflict (business_date) do update
  set expected_total = excluded.expected_total,
      counted_total = excluded.counted_total,
      difference = excluded.difference,
      payments = excluded.payments,
      notes = excluded.notes,
      closed_by = excluded.closed_by,
      closed_at = excluded.closed_at
  returning * into saved_closure;

  perform public.record_server_audit_event(
    'cash_day_closed',
    'report',
    saved_closure.id,
    saved_closure.business_date::text,
    jsonb_build_object(
      'business_date', saved_closure.business_date,
      'expected_total', saved_closure.expected_total,
      'counted_total', saved_closure.counted_total,
      'difference', saved_closure.difference
    ),
    case when saved_closure.difference <> 0 then 'high' else 'normal' end
  );

  return saved_closure;
end;
$$;

create or replace function public.record_purchase_restock(purchase_input jsonb)
returns public.inventory_purchases
language plpgsql
security definer
set search_path = public
as $$
declare
  next_stock integer := 0;
  purchase_quantity integer := greatest(coalesce((purchase_input ->> 'quantity')::integer, 0), 0);
  saved_purchase public.inventory_purchases%rowtype;
  target_product public.products%rowtype;
begin
  if not public.has_admin_role(array['owner', 'seller']) then
    raise exception 'insufficient_admin_role';
  end if;

  if purchase_quantity <= 0 then
    raise exception 'invalid_purchase_quantity';
  end if;

  select *
  into saved_purchase
  from public.inventory_purchases
  where id = purchase_input ->> 'id';

  if found then
    return saved_purchase;
  end if;

  select *
  into target_product
  from public.products
  where id = purchase_input ->> 'product_id'
  for update;

  if not found then
    raise exception 'product_not_found';
  end if;

  if not public.claim_admin_rpc_action(
    coalesce(purchase_input ->> 'client_action_id', purchase_input ->> 'id'),
    'purchase_restock_recorded',
    'stock',
    target_product.id
  ) then
    select *
    into saved_purchase
    from public.inventory_purchases
    where id = purchase_input ->> 'id';

    if found then
      return saved_purchase;
    end if;

    raise exception 'idempotent_action_result_not_found';
  end if;

  insert into public.inventory_purchases (
    id,
    product_id,
    product_name,
    supplier_name,
    quantity,
    unit_cost,
    note,
    created_by,
    created_at
  )
  values (
    coalesce(nullif(purchase_input ->> 'id', ''), 'purchase-' || target_product.id || '-' || extract(epoch from now())::text),
    target_product.id,
    coalesce(nullif(purchase_input ->> 'product_name', ''), target_product.name),
    coalesce(nullif(purchase_input ->> 'supplier_name', ''), 'Proveedor por definir'),
    purchase_quantity,
    greatest(coalesce((purchase_input ->> 'unit_cost')::numeric, 0), 0),
    nullif(purchase_input ->> 'note', ''),
    auth.jwt() ->> 'email',
    coalesce(nullif(purchase_input ->> 'created_at', '')::timestamptz, now())
  )
  on conflict (id) do nothing
  returning * into saved_purchase;

  if not found then
    select *
    into saved_purchase
    from public.inventory_purchases
    where id = purchase_input ->> 'id';

    return saved_purchase;
  end if;

  next_stock := target_product.stock + purchase_quantity;

  update public.products
  set stock = next_stock,
      updated_at = now()
  where id = target_product.id;

  insert into public.stock_movements (
    product_id,
    product_name,
    quantity,
    previous_stock,
    next_stock,
    movement_type,
    reason
  )
  values (
    target_product.id,
    target_product.name,
    purchase_quantity,
    target_product.stock,
    next_stock,
    'entry',
    coalesce(nullif(purchase_input ->> 'note', ''), 'Entrada de mercaderia')
  );

  perform public.record_server_audit_event(
    'purchase_restock_recorded',
    'stock',
    target_product.id,
    saved_purchase.id,
    jsonb_build_object(
      'purchase_id', saved_purchase.id,
      'product_name', target_product.name,
      'quantity', purchase_quantity,
      'unit_cost', saved_purchase.unit_cost,
      'supplier_name', saved_purchase.supplier_name,
      'previous_stock', target_product.stock,
      'next_stock', next_stock
    ),
    'normal'
  );

  return saved_purchase;
end;
$$;

grant execute on function public.change_order_status(text, text, text) to authenticated;
grant execute on function public.cancel_order(text, text) to authenticated;
grant execute on function public.assign_courier(text, text, text) to authenticated;
grant execute on function public.adjust_stock(text, integer, text, text) to authenticated;
grant execute on function public.close_cash_day(jsonb) to authenticated;
grant execute on function public.record_purchase_restock(jsonb) to authenticated;
