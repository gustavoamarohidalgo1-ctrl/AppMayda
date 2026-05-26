create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  previous_status text check (previous_status is null or previous_status in ('pending', 'confirmed', 'ready', 'delivered', 'cancelled')),
  next_status text not null check (next_status in ('pending', 'confirmed', 'ready', 'delivered', 'cancelled')),
  actor_email text not null default '',
  source text not null default 'status_changed',
  changed_at timestamptz not null default now()
);

create index if not exists order_status_history_order_id_idx on public.order_status_history(order_id, changed_at desc);
create index if not exists order_status_history_changed_at_idx on public.order_status_history(changed_at desc);

alter table public.order_status_history enable row level security;

drop policy if exists "Order operators can read status history" on public.order_status_history;
create policy "Order operators can read status history"
on public.order_status_history for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'courier']));

create or replace function public.record_order_status_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (
      order_id,
      previous_status,
      next_status,
      actor_email,
      source,
      changed_at
    )
    values (
      new.id,
      null,
      new.status,
      coalesce(auth.jwt() ->> 'email', ''),
      'order_created',
      coalesce(new.client_created_at, new.created_at, now())
    );

    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.order_status_history (
      order_id,
      previous_status,
      next_status,
      actor_email,
      source,
      changed_at
    )
    values (
      new.id,
      old.status,
      new.status,
      coalesce(auth.jwt() ->> 'email', ''),
      'status_changed',
      now()
    );
  end if;

  return new;
end;
$$;

drop trigger if exists orders_record_initial_status on public.orders;
create trigger orders_record_initial_status
after insert on public.orders
for each row
execute function public.record_order_status_history();

drop trigger if exists orders_record_status_history on public.orders;
create trigger orders_record_status_history
after update of status on public.orders
for each row
execute function public.record_order_status_history();

insert into public.order_status_history (
  order_id,
  previous_status,
  next_status,
  actor_email,
  source,
  changed_at
)
select
  orders.id,
  null,
  orders.status,
  '',
  'backfill',
  coalesce(orders.client_created_at, orders.created_at, now())
from public.orders
where not exists (
  select 1
  from public.order_status_history
  where order_status_history.order_id = orders.id
);
