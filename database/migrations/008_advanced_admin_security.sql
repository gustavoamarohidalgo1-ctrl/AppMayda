-- Advanced admin security: device/session audit fields and fine-grained
-- permissions for product price, stock, reports and team operations.

alter table public.audit_events
add column if not exists device_id text not null default '',
add column if not exists session_id text,
add column if not exists metadata jsonb not null default '{}'::jsonb,
add column if not exists risk_level text not null default 'normal';

create index if not exists audit_events_device_id_idx on public.audit_events(device_id);
create index if not exists audit_events_risk_level_idx on public.audit_events(risk_level);

create or replace function public.has_admin_permission(permission_input text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case public.admin_role()
    when 'owner' then true
    when 'seller' then permission_input = any(array[
      'customers.read',
      'orders.cancel',
      'orders.detail.write',
      'orders.read',
      'orders.status.write',
      'product.basic.write',
      'product.read',
      'product.stock.write',
      'product.visibility.write'
    ])
    when 'courier' then permission_input = any(array[
      'orders.read',
      'orders.status.write'
    ])
    else false
  end;
$$;

create or replace function public.adjust_stock(product_id_input text, quantity_delta integer, reason_input text)
returns public.products
language plpgsql
security definer
set search_path = public
as $$
declare
  target_product public.products%rowtype;
  updated_product public.products%rowtype;
  next_stock integer := 0;
  real_quantity integer := 0;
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
    coalesce(nullif(reason_input, ''), 'Ajuste manual de stock')
  );

  return updated_product;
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
  if not public.has_admin_permission('product.stock.write') then
    raise exception 'insufficient_admin_permission';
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

  return saved_purchase;
end;
$$;

drop policy if exists "Authenticated admins can manage products" on public.products;
drop policy if exists "Catalog managers can manage products" on public.products;
drop policy if exists "Catalog operators can read products" on public.products;
drop policy if exists "Owners can create products" on public.products;
drop policy if exists "Owners can update products directly" on public.products;
drop policy if exists "Owners can delete products" on public.products;

create policy "Catalog operators can read products"
on public.products for select
to authenticated
using (public.has_admin_permission('product.read'));

create policy "Owners can create products"
on public.products for insert
to authenticated
with check (public.has_admin_permission('product.create'));

create policy "Owners can update products directly"
on public.products for update
to authenticated
using (public.has_admin_permission('product.price.write'))
with check (public.has_admin_permission('product.price.write'));

create policy "Owners can delete products"
on public.products for delete
to authenticated
using (public.has_admin_permission('product.delete'));

grant execute on function public.has_admin_permission(text) to authenticated;
grant execute on function public.adjust_stock(text, integer, text) to authenticated;
grant execute on function public.update_product_patch(text, timestamptz, jsonb) to authenticated;
grant execute on function public.record_purchase_restock(jsonb) to authenticated;
