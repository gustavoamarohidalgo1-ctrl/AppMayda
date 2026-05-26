-- Inventory consistency: per-product patches with optimistic locking and
-- transactional restock purchases.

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
  if not public.has_admin_role(array['owner', 'seller']) then
    raise exception 'insufficient_admin_role';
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

grant execute on function public.update_product_patch(text, timestamptz, jsonb) to authenticated;
grant execute on function public.record_purchase_restock(jsonb) to authenticated;
