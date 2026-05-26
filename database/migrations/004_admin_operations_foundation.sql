-- Admin operations foundation: secure RPCs, real cash closures, purchases and CRM notes.

create table if not exists public.cash_closures (
  id text primary key,
  business_date date not null unique,
  expected_total numeric(10, 2) not null default 0 check (expected_total >= 0),
  counted_total numeric(10, 2) not null default 0 check (counted_total >= 0),
  difference numeric(10, 2) not null default 0,
  payments jsonb not null default '[]'::jsonb,
  notes text not null default '',
  closed_by text,
  closed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_purchases (
  id text primary key,
  product_id text references public.products(id) on delete set null,
  product_name text not null,
  supplier_name text not null default 'Proveedor por definir',
  quantity integer not null check (quantity > 0),
  unit_cost numeric(10, 2) not null default 0 check (unit_cost >= 0),
  note text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_profiles (
  phone text primary key,
  display_name text,
  note text,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists cash_closures_set_updated_at on public.cash_closures;
create trigger cash_closures_set_updated_at
before update on public.cash_closures
for each row
execute function public.set_updated_at();

drop trigger if exists inventory_purchases_set_updated_at on public.inventory_purchases;
create trigger inventory_purchases_set_updated_at
before update on public.inventory_purchases
for each row
execute function public.set_updated_at();

drop trigger if exists customer_profiles_set_updated_at on public.customer_profiles;
create trigger customer_profiles_set_updated_at
before update on public.customer_profiles
for each row
execute function public.set_updated_at();

alter table public.cash_closures enable row level security;
alter table public.inventory_purchases enable row level security;
alter table public.customer_profiles enable row level security;

drop policy if exists "Admins can manage cash closures" on public.cash_closures;
create policy "Admins can manage cash closures"
on public.cash_closures for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can manage inventory purchases" on public.inventory_purchases;
create policy "Admins can manage inventory purchases"
on public.inventory_purchases for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can manage customer profiles" on public.customer_profiles;
create policy "Admins can manage customer profiles"
on public.customer_profiles for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create or replace function public.change_order_status(order_id_input text, status_input text)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_order public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  if status_input not in ('pending', 'confirmed', 'ready', 'delivered', 'cancelled') then
    raise exception 'invalid_order_status';
  end if;

  update public.orders
  set status = status_input
  where id = order_id_input
  returning * into updated_order;

  if not found then
    raise exception 'order_not_found';
  end if;

  return updated_order;
end;
$$;

create or replace function public.cancel_order(order_id_input text)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.change_order_status(order_id_input, 'cancelled');
end;
$$;

create or replace function public.assign_courier(order_id_input text, courier_email_input text)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_order public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  update public.orders
  set courier_email = nullif(trim(coalesce(courier_email_input, '')), '')
  where id = order_id_input
  returning * into updated_order;

  if not found then
    raise exception 'order_not_found';
  end if;

  return updated_order;
end;
$$;

create or replace function public.adjust_stock(product_id_input text, quantity_delta integer, reason_input text)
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
  if not public.is_admin() then
    raise exception 'not_admin';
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
    coalesce(nullif(trim(reason_input), ''), 'Ajuste admin')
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
  saved_closure public.cash_closures%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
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
    'cash-' || next_business_date::text,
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

  return saved_closure;
end;
$$;

grant execute on function public.change_order_status(text, text) to authenticated;
grant execute on function public.cancel_order(text) to authenticated;
grant execute on function public.assign_courier(text, text) to authenticated;
grant execute on function public.adjust_stock(text, integer, text) to authenticated;
grant execute on function public.close_cash_day(jsonb) to authenticated;
