-- Add cashier and accountant roles, tighten sensitive admin actions, and keep
-- Supabase as the authority for UI-visible permissions.

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname
    from pg_constraint
    where conrelid = 'public.admin_users'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.admin_users drop constraint if exists %I', constraint_name);
  end loop;
end $$;

alter table public.admin_users
add constraint admin_users_role_check
check (role in ('owner', 'seller', 'cashier', 'courier', 'accountant'));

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
      'orders.dispatch.write',
      'orders.detail.write',
      'orders.payment.write',
      'orders.read',
      'orders.status.write',
      'product.basic.write',
      'product.read',
      'product.stock.write',
      'product.visibility.write'
    ])
    when 'cashier' then permission_input = any(array[
      'cash.manage',
      'orders.payment.write',
      'orders.read',
      'product.read'
    ])
    when 'courier' then permission_input = any(array[
      'orders.read',
      'orders.status.write'
    ])
    when 'accountant' then permission_input = any(array[
      'audit.read',
      'customers.read',
      'orders.read',
      'product.export',
      'product.read',
      'reports.view'
    ])
    else false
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

  if payment_status_input not in ('pending', 'review_required', 'verified', 'rejected', 'refunded') then
    raise exception 'invalid_payment_status';
  end if;

  if not public.has_admin_role(array['owner', 'seller', 'cashier']) then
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

  if public.is_order_locked_by_cash_closure(order_id_input) then
    raise exception 'order_locked_by_cash_closure';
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
    case when payment_status_input in ('review_required', 'rejected', 'refunded') then 'high' else 'normal' end
  );

  return updated_order;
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
  next_shift_id text := coalesce(nullif(trim(coalesce(closure_input ->> 'shift_id', '')), ''), 'shift-' || next_business_date::text || '-server');
  next_difference numeric := coalesce((closure_input ->> 'difference')::numeric, 0);
  next_difference_reason text := nullif(trim(coalesce(closure_input ->> 'difference_reason', '')), '');
  next_opened_at timestamptz := coalesce(nullif(closure_input ->> 'opened_at', '')::timestamptz, now());
  next_opened_by text := coalesce(nullif(trim(coalesce(closure_input ->> 'opened_by', '')), ''), auth.jwt() ->> 'email', 'admin');
  next_closed_at timestamptz := coalesce(nullif(closure_input ->> 'closed_at', '')::timestamptz, now());
  next_closed_by text := coalesce(nullif(trim(coalesce(closure_input ->> 'closed_by', '')), ''), auth.jwt() ->> 'email', 'admin');
  saved_closure public.cash_closures%rowtype;
begin
  perform set_config('appmayda.admin_rpc', 'true', true);

  if not public.has_admin_role(array['owner', 'cashier']) then
    raise exception 'insufficient_admin_role';
  end if;

  if abs(next_difference) >= 0.01 and next_difference_reason is null then
    raise exception 'cash_difference_reason_required';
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
    shift_id,
    opened_at,
    opened_by,
    expected_total,
    counted_total,
    difference,
    difference_reason,
    payments,
    snapshot,
    notes,
    closed_by,
    closed_at
  )
  values (
    next_closure_id,
    next_business_date,
    next_shift_id,
    next_opened_at,
    next_opened_by,
    greatest(coalesce((closure_input ->> 'expected_total')::numeric, 0), 0),
    greatest(coalesce((closure_input ->> 'counted_total')::numeric, 0), 0),
    next_difference,
    coalesce(next_difference_reason, ''),
    coalesce(closure_input -> 'payments', '[]'::jsonb),
    coalesce(closure_input -> 'snapshot', '{}'::jsonb),
    coalesce(closure_input ->> 'notes', ''),
    next_closed_by,
    next_closed_at
  )
  on conflict (business_date) do update
  set shift_id = excluded.shift_id,
      opened_at = excluded.opened_at,
      opened_by = excluded.opened_by,
      expected_total = excluded.expected_total,
      counted_total = excluded.counted_total,
      difference = excluded.difference,
      difference_reason = excluded.difference_reason,
      payments = excluded.payments,
      snapshot = excluded.snapshot,
      notes = excluded.notes,
      closed_by = excluded.closed_by,
      closed_at = excluded.closed_at
  returning * into saved_closure;

  insert into public.cash_shifts (
    id,
    business_date,
    status,
    opened_at,
    opened_by,
    opening_note,
    closed_at,
    closed_by,
    closing_note,
    closure_id
  )
  values (
    next_shift_id,
    next_business_date,
    'closed',
    next_opened_at,
    next_opened_by,
    coalesce(closure_input ->> 'opening_note', ''),
    next_closed_at,
    next_closed_by,
    coalesce(closure_input ->> 'notes', ''),
    saved_closure.id
  )
  on conflict (id) do update
  set status = 'closed',
      business_date = excluded.business_date,
      opened_at = excluded.opened_at,
      opened_by = excluded.opened_by,
      closed_at = excluded.closed_at,
      closed_by = excluded.closed_by,
      closing_note = excluded.closing_note,
      closure_id = excluded.closure_id;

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
      'difference_reason', saved_closure.difference_reason,
      'shift_id', saved_closure.shift_id,
      'snapshot_orders', coalesce(jsonb_array_length(saved_closure.snapshot -> 'orders'), 0)
    ),
    case when saved_closure.difference <> 0 then 'high' else 'normal' end
  );

  return saved_closure;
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
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']) then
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

drop policy if exists "Order operators can read orders" on public.orders;
create policy "Order operators can read orders"
on public.orders for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Order operators can read order items" on public.order_items;
create policy "Order operators can read order items"
on public.order_items for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Order operators can read status history" on public.order_status_history;
create policy "Order operators can read status history"
on public.order_status_history for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Order operators can read courier history" on public.order_courier_history;
create policy "Order operators can read courier history"
on public.order_courier_history for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Order operators can read payment history" on public.order_payment_history;
create policy "Order operators can read payment history"
on public.order_payment_history for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Stock managers can read stock movements" on public.stock_movements;
create policy "Stock managers can read stock movements"
on public.stock_movements for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']));

drop policy if exists "Admins can read audit events" on public.audit_events;
create policy "Admins can read audit events"
on public.audit_events for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Admins can insert audit events" on public.audit_events;
create policy "Admins can insert audit events"
on public.audit_events for insert
to authenticated
with check (
  public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant'])
  and actor_email = (auth.jwt() ->> 'email')
);

drop policy if exists "Owners can read cash closures" on public.cash_closures;
create policy "Owners can read cash closures"
on public.cash_closures for select
to authenticated
using (public.has_admin_role(array['owner', 'cashier', 'accountant']));

drop policy if exists "Owners can manage cash shifts" on public.cash_shifts;
create policy "Owners can manage cash shifts"
on public.cash_shifts for all
to authenticated
using (public.has_admin_role(array['owner', 'cashier']))
with check (public.has_admin_role(array['owner', 'cashier']));

drop policy if exists "Owners can manage operating expenses" on public.operating_expenses;
create policy "Owners can manage operating expenses"
on public.operating_expenses for all
to authenticated
using (public.has_admin_role(array['owner', 'cashier']))
with check (public.has_admin_role(array['owner', 'cashier']));

drop policy if exists "Catalog managers can read inventory purchases" on public.inventory_purchases;
create policy "Catalog managers can read inventory purchases"
on public.inventory_purchases for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']));

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema public to service_role';
    execute 'grant all privileges on all tables in schema public to service_role';
    execute 'grant all privileges on all sequences in schema public to service_role';
  end if;

  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Payment proofs are readable by admins" on storage.objects';
    execute 'create policy "Payment proofs are readable by admins" on storage.objects for select to authenticated using (bucket_id = ''payment-proofs'' and public.has_admin_role(array[''owner'', ''seller'', ''cashier'']))';
  end if;
end $$;

insert into public.schema_migrations (version, name, source)
values ('033', 'fine_grained_admin_security', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source,
    applied_at = now();
