-- Timestamp maintenance and protected order status workflow.

alter table public.products
add column if not exists updated_at timestamptz not null default now();

alter table public.orders
add column if not exists updated_at timestamptz not null default now();

alter table public.promotion_settings
add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
before update on public.products
for each row
execute function public.set_updated_at();

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
before update on public.orders
for each row
execute function public.set_updated_at();

drop trigger if exists promotion_settings_set_updated_at on public.promotion_settings;
create trigger promotion_settings_set_updated_at
before update on public.promotion_settings
for each row
execute function public.set_updated_at();

create or replace function public.validate_order_status_transition()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  if old.status = 'pending' and new.status in ('confirmed', 'cancelled') then
    return new;
  end if;

  if old.status = 'confirmed' and new.status in ('ready', 'cancelled') then
    return new;
  end if;

  if old.status = 'ready' and new.status in ('delivered', 'cancelled') then
    return new;
  end if;

  raise exception 'invalid_order_status_transition';
end;
$$;

drop trigger if exists orders_validate_status_transition on public.orders;
create trigger orders_validate_status_transition
before update of status on public.orders
for each row
execute function public.validate_order_status_transition();

create or replace function public.restore_inventory_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status in ('pending', 'confirmed', 'ready') then
    update public.products
    set stock = products.stock + order_items.quantity,
        sold_count = greatest(products.sold_count - order_items.quantity, 0),
        updated_at = now()
    from public.order_items
    where order_items.order_id = new.id
      and order_items.product_id = products.id;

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
      order_items.product_id,
      order_items.product_name,
      order_items.quantity,
      products.stock - order_items.quantity,
      products.stock,
      'restore',
      'Pedido cancelado ' || new.id
    from public.order_items
    join public.products on products.id = order_items.product_id
    where order_items.order_id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists orders_restore_inventory_on_cancel on public.orders;
create trigger orders_restore_inventory_on_cancel
after update of status on public.orders
for each row
execute function public.restore_inventory_on_cancel();
