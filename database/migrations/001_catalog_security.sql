-- Public catalog hardening.
-- Keeps product cost and inactive products out of the customer app while the admin
-- keeps using public.products with authenticated RLS policies.

alter table public.products
add column if not exists min_stock integer not null default 5 check (min_stock >= 0);

alter table public.products
add column if not exists cost numeric(10, 2) check (cost is null or cost >= 0);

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
  active
from public.products
where active = true;

revoke select on public.products from anon;
grant select on public.catalog_products to anon, authenticated;

drop policy if exists "Products are readable" on public.products;
