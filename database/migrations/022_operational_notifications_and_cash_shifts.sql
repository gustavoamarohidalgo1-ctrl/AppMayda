-- Strengthen cash shifts and lock orders once they are included in a closed cash snapshot.

alter table public.cash_closures
add column if not exists shift_id text,
add column if not exists opened_at timestamptz,
add column if not exists opened_by text,
add column if not exists difference_reason text not null default '';

create table if not exists public.cash_shifts (
  id text primary key,
  business_date date not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  opened_at timestamptz not null default now(),
  opened_by text not null default '',
  opening_note text not null default '',
  closed_at timestamptz,
  closed_by text,
  closing_note text,
  closure_id text references public.cash_closures(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists cash_shifts_set_updated_at on public.cash_shifts;
create trigger cash_shifts_set_updated_at
before update on public.cash_shifts
for each row
execute function public.set_updated_at();

alter table public.cash_shifts enable row level security;

drop policy if exists "Owners can manage cash shifts" on public.cash_shifts;
create policy "Owners can manage cash shifts"
on public.cash_shifts for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create or replace function public.is_order_locked_by_cash_closure(order_id_input text)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.cash_closures
    where snapshot -> 'orders' @> jsonb_build_array(jsonb_build_object('id', order_id_input))
  );
$$;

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

  if public.is_order_locked_by_cash_closure(order_id_input) then
    raise exception 'order_locked_by_cash_closure';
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

  if public.is_order_locked_by_cash_closure(order_id_input) then
    raise exception 'order_locked_by_cash_closure';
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

  if payment_status_input not in ('pending', 'review_required', 'verified', 'rejected', 'refunded') then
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

  if not public.has_admin_role(array['owner']) then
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

  if public.is_order_locked_by_cash_closure(old.id) and to_jsonb(new) is distinct from to_jsonb(old) then
    raise exception 'order_locked_by_cash_closure';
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
