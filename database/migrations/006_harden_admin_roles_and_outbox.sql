-- Harden admin server-side permissions by role.
-- UI role checks are convenience only; Supabase remains the authority.

drop policy if exists "Order operators can update orders" on public.orders;
drop policy if exists "Order managers can update orders" on public.orders;
create policy "Order managers can update orders"
on public.orders for update
to authenticated
using (public.has_admin_role(array['owner', 'seller']))
with check (public.has_admin_role(array['owner', 'seller']));

create or replace function public.change_order_status(order_id_input text, status_input text)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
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
  if not public.has_admin_role(array['owner', 'seller']) then
    raise exception 'insufficient_admin_role';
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
  if not public.has_admin_role(array['owner', 'seller']) then
    raise exception 'insufficient_admin_role';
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
  if not public.has_admin_role(array['owner']) then
    raise exception 'insufficient_admin_role';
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
