-- Daily operating expenses for cash close and accounting reports.

create table if not exists public.operating_expenses (
  id text primary key,
  business_date date not null,
  category text not null check (category in ('movilidad', 'bolsas', 'servicios', 'sueldos', 'otros')),
  amount numeric(10, 2) not null default 0 check (amount >= 0),
  payment_method text not null check (payment_method in ('Efectivo', 'Yape', 'Plin')),
  note text,
  paid_by text,
  client_action_id text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists operating_expenses_set_updated_at on public.operating_expenses;
create trigger operating_expenses_set_updated_at
before update on public.operating_expenses
for each row
execute function public.set_updated_at();

alter table public.operating_expenses enable row level security;

grant select, insert, update on public.operating_expenses to authenticated;

drop policy if exists "Owners can manage operating expenses" on public.operating_expenses;
create policy "Owners can manage operating expenses"
on public.operating_expenses for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));
