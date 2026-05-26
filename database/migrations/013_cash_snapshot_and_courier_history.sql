-- Preserve cash close snapshots and courier assignment history.

alter table public.cash_closures
add column if not exists snapshot jsonb not null default '{}'::jsonb;

create table if not exists public.order_courier_history (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  previous_courier_email text,
  next_courier_email text,
  actor_email text not null default '',
  source text not null default 'courier_changed',
  changed_at timestamptz not null default now()
);

create index if not exists order_courier_history_order_id_idx on public.order_courier_history(order_id, changed_at desc);
create index if not exists order_courier_history_changed_at_idx on public.order_courier_history(changed_at desc);

alter table public.order_courier_history enable row level security;

drop policy if exists "Order operators can read courier history" on public.order_courier_history;
create policy "Order operators can read courier history"
on public.order_courier_history for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'courier']));

create or replace function public.record_order_courier_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.courier_email is distinct from old.courier_email then
    insert into public.order_courier_history (
      order_id,
      previous_courier_email,
      next_courier_email,
      actor_email,
      source,
      changed_at
    )
    values (
      new.id,
      old.courier_email,
      new.courier_email,
      coalesce(auth.jwt() ->> 'email', ''),
      'courier_changed',
      now()
    );
  end if;

  return new;
end;
$$;

drop trigger if exists orders_record_courier_history on public.orders;
create trigger orders_record_courier_history
after update of courier_email on public.orders
for each row
execute function public.record_order_courier_history();

insert into public.order_courier_history (
  order_id,
  previous_courier_email,
  next_courier_email,
  actor_email,
  source,
  changed_at
)
select
  orders.id,
  null,
  orders.courier_email,
  '',
  'backfill',
  coalesce(orders.client_created_at, orders.created_at, now())
from public.orders
where orders.courier_email is not null
  and not exists (
    select 1
    from public.order_courier_history
    where order_courier_history.order_id = orders.id
  );

alter table if exists public.order_courier_history replica identity full;

do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    begin
      alter publication supabase_realtime add table public.order_courier_history;
    exception
      when duplicate_object then null;
    end;
  end if;
end $$;

create or replace function public.close_cash_day(closure_input jsonb)
returns public.cash_closures
language plpgsql
security definer
set search_path = public
as $$
declare
  next_business_date date := coalesce(nullif(closure_input ->> 'business_date', '')::date, current_date);
  next_closure_id text := 'cash-' || next_business_date::text;
  saved_closure public.cash_closures%rowtype;
begin
  if not public.has_admin_role(array['owner']) then
    raise exception 'insufficient_admin_role';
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
    expected_total,
    counted_total,
    difference,
    payments,
    snapshot,
    notes,
    closed_by,
    closed_at
  )
  values (
    next_closure_id,
    next_business_date,
    greatest(coalesce((closure_input ->> 'expected_total')::numeric, 0), 0),
    greatest(coalesce((closure_input ->> 'counted_total')::numeric, 0), 0),
    coalesce((closure_input ->> 'difference')::numeric, 0),
    coalesce(closure_input -> 'payments', '[]'::jsonb),
    coalesce(closure_input -> 'snapshot', '{}'::jsonb),
    coalesce(closure_input ->> 'notes', ''),
    auth.jwt() ->> 'email',
    coalesce(nullif(closure_input ->> 'closed_at', '')::timestamptz, now())
  )
  on conflict (business_date) do update
  set expected_total = excluded.expected_total,
      counted_total = excluded.counted_total,
      difference = excluded.difference,
      payments = excluded.payments,
      snapshot = excluded.snapshot,
      notes = excluded.notes,
      closed_by = excluded.closed_by,
      closed_at = excluded.closed_at
  returning * into saved_closure;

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
      'snapshot_orders', coalesce(jsonb_array_length(saved_closure.snapshot -> 'orders'), 0)
    ),
    case when saved_closure.difference <> 0 then 'high' else 'normal' end
  );

  return saved_closure;
end;
$$;

grant execute on function public.close_cash_day(jsonb) to authenticated;
