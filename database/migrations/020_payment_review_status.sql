-- Add a review-required payment status for stronger Yape/Plin reconciliation.

do $$
declare
  constraint_record record;
begin
  for constraint_record in
    select conname
    from pg_constraint
    where conrelid = 'public.orders'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%payment_status%'
  loop
    execute format('alter table public.orders drop constraint if exists %I', constraint_record.conname);
  end loop;

  for constraint_record in
    select conname
    from pg_constraint
    where conrelid = 'public.order_payment_history'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%payment_status%'
  loop
    execute format('alter table public.order_payment_history drop constraint if exists %I', constraint_record.conname);
  end loop;
end $$;

alter table public.orders
add constraint orders_payment_status_check
check (payment_status in ('pending', 'review_required', 'verified', 'rejected', 'refunded'));

alter table public.order_payment_history
add constraint order_payment_history_previous_payment_status_check
check (previous_payment_status is null or previous_payment_status in ('pending', 'review_required', 'verified', 'rejected', 'refunded'));

alter table public.order_payment_history
add constraint order_payment_history_next_payment_status_check
check (next_payment_status in ('pending', 'review_required', 'verified', 'rejected', 'refunded'));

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
