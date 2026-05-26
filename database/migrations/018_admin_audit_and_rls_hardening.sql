-- Admin audit and stricter RLS for operational tables.
-- Critical admin changes are recorded from the database, even when they do
-- not pass through the React Native client audit helper.

create or replace function public.is_admin_rpc_context()
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(current_setting('appmayda.admin_rpc', true), '') = 'true';
$$;

create or replace function public.jsonb_changed_keys(old_data jsonb, new_data jsonb)
returns text[]
language plpgsql
immutable
set search_path = public
as $$
declare
  changed_keys text[] := '{}';
  key_name text;
begin
  for key_name in
    select key
    from (
      select jsonb_object_keys(coalesce(old_data, '{}'::jsonb)) as key
      union
      select jsonb_object_keys(coalesce(new_data, '{}'::jsonb)) as key
    ) keys
    order by key
  loop
    if (old_data -> key_name) is distinct from (new_data -> key_name) then
      changed_keys := array_append(changed_keys, key_name);
    end if;
  end loop;

  return changed_keys;
end;
$$;

create or replace function public.record_admin_table_audit_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  after_data jsonb := '{}'::jsonb;
  audit_action text;
  audit_detail text;
  before_data jsonb := '{}'::jsonb;
  changed_fields text[] := '{}';
  entity_id_value text;
  entity_type_value text;
  row_data jsonb := '{}'::jsonb;
  risk_level_value text := 'normal';
begin
  if not public.has_admin_role(array['owner', 'seller', 'courier']) then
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

  row_data := case when tg_op = 'DELETE' then before_data else after_data end;

  if tg_op = 'UPDATE' then
    changed_fields := array_remove(public.jsonb_changed_keys(before_data, after_data), 'updated_at');

    if array_length(changed_fields, 1) is null then
      return new;
    end if;
  end if;

  entity_type_value := case tg_table_name
    when 'admin_users' then 'admin_user'
    when 'cash_closures' then 'report'
    when 'categories' then 'category'
    when 'inventory_purchases' then 'stock'
    when 'orders' then 'order'
    when 'products' then 'product'
    when 'promotion_settings' then 'promotion'
    when 'stock_movements' then 'stock'
    else tg_table_name
  end;

  entity_id_value := coalesce(
    row_data ->> 'id',
    row_data ->> 'email',
    row_data ->> 'product_id',
    row_data ->> 'phone',
    'unknown'
  );

  audit_action := entity_type_value || '_' || lower(tg_op);
  audit_detail := case tg_table_name
    when 'admin_users' then coalesce(row_data ->> 'email', 'Usuario admin')
    when 'cash_closures' then coalesce(row_data ->> 'business_date', row_data ->> 'id', 'Cierre de caja')
    when 'categories' then coalesce(row_data ->> 'name', row_data ->> 'id', 'Categoria')
    when 'inventory_purchases' then coalesce(row_data ->> 'product_name', row_data ->> 'id', 'Compra')
    when 'orders' then coalesce(row_data ->> 'id', 'Pedido')
    when 'products' then coalesce(row_data ->> 'name', row_data ->> 'id', 'Producto')
    when 'promotion_settings' then coalesce(row_data ->> 'id', 'Promociones')
    when 'stock_movements' then coalesce(row_data ->> 'product_name', row_data ->> 'id', 'Movimiento de stock')
    else entity_id_value
  end;

  if array_length(changed_fields, 1) is not null then
    audit_detail := audit_detail || ' - campos: ' || array_to_string(changed_fields, ', ');
  end if;

  if tg_table_name in ('admin_users', 'cash_closures')
    or changed_fields && array[
      'active',
      'cost',
      'counted_total',
      'courier_email',
      'difference',
      'payment_status',
      'price',
      'role',
      'status',
      'stock'
    ] then
    risk_level_value := 'high';
  end if;

  insert into public.audit_events (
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
    coalesce(nullif(auth.jwt() ->> 'email', ''), 'server'),
    audit_action,
    entity_type_value,
    entity_id_value,
    audit_detail,
    'server-trigger',
    null,
    jsonb_build_object(
      'admin_rpc', public.is_admin_rpc_context(),
      'changed_fields', to_jsonb(changed_fields),
      'operation', tg_op,
      'table', tg_table_name
    ),
    risk_level_value
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

create or replace function public.guard_admin_order_direct_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin_rpc_context() then
    return new;
  end if;

  if not public.has_admin_permission('orders.detail.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  if new.status is distinct from old.status
    or new.payment_status is distinct from old.payment_status
    or new.courier_email is distinct from old.courier_email then
    raise exception 'use_admin_rpc_for_order_status_payment_or_courier';
  end if;

  if new.customer_name is distinct from old.customer_name
    or new.customer_phone is distinct from old.customer_phone
    or new.customer_address is distinct from old.customer_address
    or new.delivery_method is distinct from old.delivery_method
    or new.payment_method is distinct from old.payment_method
    or new.subtotal is distinct from old.subtotal
    or new.discount_amount is distinct from old.discount_amount
    or new.delivery_fee is distinct from old.delivery_fee
    or new.total is distinct from old.total
    or new.client_created_at is distinct from old.client_created_at
    or new.created_at is distinct from old.created_at then
    raise exception 'order_core_fields_are_immutable';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_guard_direct_admin_update on public.orders;
create trigger orders_guard_direct_admin_update
before update on public.orders
for each row
execute function public.guard_admin_order_direct_update();

drop trigger if exists admin_users_admin_audit on public.admin_users;
create trigger admin_users_admin_audit
after insert or update or delete on public.admin_users
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists cash_closures_admin_audit on public.cash_closures;
create trigger cash_closures_admin_audit
after insert or update or delete on public.cash_closures
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists categories_admin_audit on public.categories;
create trigger categories_admin_audit
after insert or update or delete on public.categories
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists inventory_purchases_admin_audit on public.inventory_purchases;
create trigger inventory_purchases_admin_audit
after insert or update or delete on public.inventory_purchases
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists orders_admin_audit on public.orders;
create trigger orders_admin_audit
after insert or update or delete on public.orders
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists products_admin_audit on public.products;
create trigger products_admin_audit
after insert or update or delete on public.products
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists promotion_settings_admin_audit on public.promotion_settings;
create trigger promotion_settings_admin_audit
after insert or update or delete on public.promotion_settings
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists stock_movements_admin_audit on public.stock_movements;
create trigger stock_movements_admin_audit
after insert or update or delete on public.stock_movements
for each row
execute function public.record_admin_table_audit_event();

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
  perform set_config('appmayda.admin_rpc', 'true', true);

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
  perform set_config('appmayda.admin_rpc', 'true', true);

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
  perform set_config('appmayda.admin_rpc', 'true', true);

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
  perform set_config('appmayda.admin_rpc', 'true', true);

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
  perform set_config('appmayda.admin_rpc', 'true', true);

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
    snapshot,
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
    coalesce(closure_input -> 'snapshot', '{}'::jsonb),
    coalesce(closure_input ->> 'notes', ''),
    auth.jwt() ->> 'email',
    coalesce(nullif(closure_input ->> 'closed_at', '')::timestamptz, now())
  )
  on conflict (business_date) do update
  set expected_total = excluded.expected_total,
      counted_total = excluded.counted_total,
      difference = excluded.difference,
      payments = excluded.payments,
      snapshot = excluded.snapshot,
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
      'difference', saved_closure.difference,
      'snapshot_orders', coalesce(jsonb_array_length(saved_closure.snapshot -> 'orders'), 0)
    ),
    case when saved_closure.difference <> 0 then 'high' else 'normal' end
  );

  return saved_closure;
end;
$$;

create or replace function public.update_product_patch(
  product_id_input text,
  expected_updated_at_input timestamptz,
  patch_input jsonb
)
returns public.products
language plpgsql
security definer
set search_path = public
as $$
declare
  target_product public.products%rowtype;
  updated_product public.products%rowtype;
begin
  perform set_config('appmayda.admin_rpc', 'true', true);

  if not public.has_admin_permission('product.basic.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  if (patch_input ? 'price' or patch_input ? 'cost' or patch_input ? 'old_price')
    and not public.has_admin_permission('product.price.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  if (patch_input ? 'min_stock') and not public.has_admin_permission('product.stock.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  if (patch_input ? 'active') and not public.has_admin_permission('product.visibility.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  select *
  into target_product
  from public.products
  where id = product_id_input
  for update;

  if not found then
    raise exception 'product_not_found';
  end if;

  if expected_updated_at_input is not null and target_product.updated_at <> expected_updated_at_input then
    raise exception 'product_changed_since_loaded';
  end if;

  update public.products
  set
    active = case when patch_input ? 'active' then (patch_input ->> 'active')::boolean else active end,
    category_id = case when patch_input ? 'category_id' then nullif(patch_input ->> 'category_id', '') else category_id end,
    cost = case when patch_input ? 'cost' then nullif(patch_input ->> 'cost', '')::numeric else cost end,
    description = case when patch_input ? 'description' then coalesce(patch_input ->> 'description', '') else description end,
    image_url = case when patch_input ? 'image_url' then coalesce(patch_input ->> 'image_url', '') else image_url end,
    min_stock = case when patch_input ? 'min_stock' then greatest((patch_input ->> 'min_stock')::integer, 0) else min_stock end,
    name = case when patch_input ? 'name' then nullif(trim(patch_input ->> 'name'), '') else name end,
    old_price = case when patch_input ? 'old_price' then nullif(patch_input ->> 'old_price', '')::numeric else old_price end,
    price = case when patch_input ? 'price' then greatest((patch_input ->> 'price')::numeric, 0) else price end,
    tag = case when patch_input ? 'tag' then nullif(trim(coalesce(patch_input ->> 'tag', '')), '') else tag end,
    unit = case when patch_input ? 'unit' then coalesce(nullif(trim(patch_input ->> 'unit'), ''), 'unidad') else unit end,
    updated_at = now()
  where id = product_id_input
  returning * into updated_product;

  return updated_product;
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
  perform set_config('appmayda.admin_rpc', 'true', true);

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
    target_product.name || ': +' || purchase_quantity,
    jsonb_build_object(
      'purchase_id', saved_purchase.id,
      'supplier_name', saved_purchase.supplier_name,
      'unit_cost', saved_purchase.unit_cost,
      'previous_stock', target_product.stock,
      'next_stock', next_stock
    ),
    'normal'
  );

  return saved_purchase;
end;
$$;

drop policy if exists "Authenticated admins can manage audit events" on public.audit_events;
drop policy if exists "Admins can manage audit events" on public.audit_events;
drop policy if exists "Admins can insert audit events" on public.audit_events;
drop policy if exists "Admins can read audit events" on public.audit_events;
create policy "Admins can read audit events"
on public.audit_events for select
to authenticated
using (public.has_admin_role(array['owner', 'seller']));

create policy "Admins can insert audit events"
on public.audit_events for insert
to authenticated
with check (
  public.has_admin_role(array['owner', 'seller', 'courier'])
  and actor_email = (auth.jwt() ->> 'email')
);

drop policy if exists "Authenticated admins can manage stock movements" on public.stock_movements;
drop policy if exists "Catalog managers can manage stock movements" on public.stock_movements;
drop policy if exists "Stock managers can insert stock movements" on public.stock_movements;
drop policy if exists "Stock managers can read stock movements" on public.stock_movements;
create policy "Stock managers can read stock movements"
on public.stock_movements for select
to authenticated
using (public.has_admin_role(array['owner', 'seller']));

create policy "Stock managers can insert stock movements"
on public.stock_movements for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Admins can manage cash closures" on public.cash_closures;
drop policy if exists "Owners can manage cash closures" on public.cash_closures;
drop policy if exists "Owners can read cash closures" on public.cash_closures;
create policy "Owners can read cash closures"
on public.cash_closures for select
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Admins can manage inventory purchases" on public.inventory_purchases;
drop policy if exists "Catalog managers can manage inventory purchases" on public.inventory_purchases;
drop policy if exists "Catalog managers can insert inventory purchases" on public.inventory_purchases;
drop policy if exists "Catalog managers can read inventory purchases" on public.inventory_purchases;
create policy "Catalog managers can read inventory purchases"
on public.inventory_purchases for select
to authenticated
using (public.has_admin_role(array['owner', 'seller']));

create policy "Catalog managers can insert inventory purchases"
on public.inventory_purchases for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Categories are readable" on public.categories;
create policy "Categories are readable"
on public.categories for select
to anon, authenticated
using (true);

drop policy if exists "Promotion settings are readable" on public.promotion_settings;
create policy "Promotion settings are readable"
on public.promotion_settings for select
to anon, authenticated
using (true);
