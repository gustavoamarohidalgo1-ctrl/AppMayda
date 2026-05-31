-- Distinguishes temporary product pauses from archival while preserving sales,
-- inventory and audit history.

alter table public.products
add column if not exists archived_at timestamptz,
add column if not exists archived_by text,
add column if not exists archive_reason text;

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
where active = true
  and archived_at is null;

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

  if (
      patch_input ? 'active'
      or patch_input ? 'archived_at'
      or patch_input ? 'archived_by'
      or patch_input ? 'archive_reason'
    )
    and not public.has_admin_permission('product.visibility.write') then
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
    archived_at = case when patch_input ? 'archived_at' then nullif(patch_input ->> 'archived_at', '')::timestamptz else archived_at end,
    archived_by = case when patch_input ? 'archived_by' then nullif(trim(coalesce(patch_input ->> 'archived_by', '')), '') else archived_by end,
    archive_reason = case when patch_input ? 'archive_reason' then nullif(trim(coalesce(patch_input ->> 'archive_reason', '')), '') else archive_reason end,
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

create index if not exists products_store_archived_idx on public.products(store_id, archived_at);

insert into public.schema_migrations (version, name, source)
values ('035', 'product_archive_metadata', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
