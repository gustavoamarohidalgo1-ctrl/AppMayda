-- Realtime multi-admin, per-user permission overrides, unified ledger storage,
-- cash workflow states and explicit inventory lots.

create table if not exists public.admin_permission_overrides (
  user_email text not null,
  permission text not null,
  allowed boolean not null,
  reason text not null default '',
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_email, permission)
);

create index if not exists admin_permission_overrides_email_idx
on public.admin_permission_overrides(lower(user_email));

drop trigger if exists admin_permission_overrides_set_updated_at on public.admin_permission_overrides;
create trigger admin_permission_overrides_set_updated_at
before update on public.admin_permission_overrides
for each row
execute function public.set_updated_at();

drop trigger if exists admin_permission_overrides_admin_audit on public.admin_permission_overrides;
create trigger admin_permission_overrides_admin_audit
after insert or update or delete on public.admin_permission_overrides
for each row
execute function public.record_admin_table_audit_event();

alter table public.admin_permission_overrides enable row level security;
grant select, insert, update, delete on public.admin_permission_overrides to authenticated;

drop policy if exists "Admins can read own permission overrides" on public.admin_permission_overrides;
create policy "Admins can read own permission overrides"
on public.admin_permission_overrides for select
to authenticated
using (
  public.has_admin_role(array['owner'])
  or lower(user_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

drop policy if exists "Owners can manage permission overrides" on public.admin_permission_overrides;
create policy "Owners can manage permission overrides"
on public.admin_permission_overrides for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

create or replace function public.has_admin_permission(permission_input text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  with current_admin as (
    select
      coalesce(auth.jwt() ->> 'email', '') as email,
      public.admin_role() as role
  ),
  user_override as (
    select allowed
    from public.admin_permission_overrides
    where lower(user_email) = lower((select email from current_admin))
      and permission = permission_input
    limit 1
  )
  select coalesce(
    (select allowed from user_override),
    case (select role from current_admin)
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
        'product.visibility.write',
        'purchases.manage'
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
    end,
    false
  );
$$;

create table if not exists public.accounting_ledger_entries (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  business_date date not null,
  source text not null check (source in ('cash_closure', 'expense', 'order', 'purchase', 'refund', 'stock_movement')),
  source_id text not null,
  account text not null check (account in ('accounts_payable', 'accounts_receivable', 'cash', 'cash_difference', 'digital_wallet', 'expenses', 'inventory', 'refunds', 'sales_revenue', 'shrinkage')),
  direction text not null check (direction in ('credit', 'debit')),
  amount numeric(10, 2) not null check (amount >= 0),
  title text not null default '',
  detail text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists accounting_ledger_entries_store_day_idx
on public.accounting_ledger_entries(store_id, business_date desc);

create index if not exists accounting_ledger_entries_source_idx
on public.accounting_ledger_entries(source, source_id);

alter table public.accounting_ledger_entries enable row level security;
grant select, insert on public.accounting_ledger_entries to authenticated;

drop policy if exists "Finance admins can read accounting ledger" on public.accounting_ledger_entries;
create policy "Finance admins can read accounting ledger"
on public.accounting_ledger_entries for select
to authenticated
using (public.has_admin_permission('reports.view') or public.has_admin_permission('cash.manage'));

drop policy if exists "Finance admins can insert accounting ledger" on public.accounting_ledger_entries;
create policy "Finance admins can insert accounting ledger"
on public.accounting_ledger_entries for insert
to authenticated
with check (public.has_admin_role(array['owner', 'cashier', 'accountant']));

create table if not exists public.inventory_lots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  product_id text not null,
  product_name text not null,
  lot_code text not null,
  supplier_name text not null default '',
  received_quantity integer not null check (received_quantity >= 0),
  remaining_quantity integer not null check (remaining_quantity >= 0),
  unit_cost numeric(10, 2) not null default 0 check (unit_cost >= 0),
  received_at timestamptz not null default now(),
  received_by text,
  expires_at date not null,
  status text not null default 'available' check (status in ('available', 'depleted', 'expired', 'reserved', 'wasted')),
  waste_reason text,
  wasted_quantity integer not null default 0 check (wasted_quantity >= 0),
  wasted_at timestamptz,
  wasted_by text,
  sale_allocations jsonb not null default '[]'::jsonb,
  client_action_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists inventory_lots_store_expiry_idx
on public.inventory_lots(store_id, expires_at, status);

create index if not exists inventory_lots_product_idx
on public.inventory_lots(product_id, expires_at);

drop trigger if exists inventory_lots_set_updated_at on public.inventory_lots;
create trigger inventory_lots_set_updated_at
before update on public.inventory_lots
for each row
execute function public.set_updated_at();

drop trigger if exists inventory_lots_admin_audit on public.inventory_lots;
create trigger inventory_lots_admin_audit
after insert or update or delete on public.inventory_lots
for each row
execute function public.record_admin_table_audit_event();

alter table public.inventory_lots enable row level security;
grant select, insert, update on public.inventory_lots to authenticated;

drop policy if exists "Inventory lots are readable by catalog admins" on public.inventory_lots;
create policy "Inventory lots are readable by catalog admins"
on public.inventory_lots for select
to authenticated
using (public.has_admin_permission('product.read') or public.has_admin_permission('orders.read'));

drop policy if exists "Stock managers can create inventory lots" on public.inventory_lots;
create policy "Stock managers can create inventory lots"
on public.inventory_lots for insert
to authenticated
with check (public.has_admin_permission('product.stock.write') or public.has_admin_permission('purchases.manage'));

drop policy if exists "Stock managers can update inventory lots" on public.inventory_lots;
create policy "Stock managers can update inventory lots"
on public.inventory_lots for update
to authenticated
using (public.has_admin_permission('product.stock.write') or public.has_admin_permission('purchases.manage'))
with check (public.has_admin_permission('product.stock.write') or public.has_admin_permission('purchases.manage'));

alter table public.cash_shifts
add column if not exists review_status text not null default 'open',
add column if not exists reviewed_at timestamptz,
add column if not exists reviewed_by text,
add column if not exists review_requested_at timestamptz,
add column if not exists review_requested_by text,
add column if not exists approved_at timestamptz,
add column if not exists approved_by text,
add column if not exists locked_at timestamptz,
add column if not exists reopened_at timestamptz,
add column if not exists reopened_by text,
add column if not exists reopen_reason text;

alter table public.cash_shifts
drop constraint if exists cash_shifts_review_status_check;

alter table public.cash_shifts
add constraint cash_shifts_review_status_check
check (review_status in ('approved', 'counted', 'locked', 'open', 'reopened', 'review_required'));

alter table public.cash_closures
add column if not exists review_status text not null default 'counted',
add column if not exists approved_at timestamptz,
add column if not exists approved_by text,
add column if not exists locked_at timestamptz,
add column if not exists reopened_at timestamptz,
add column if not exists reopened_by text,
add column if not exists reopen_reason text;

alter table public.cash_closures
drop constraint if exists cash_closures_review_status_check;

alter table public.cash_closures
add constraint cash_closures_review_status_check
check (review_status in ('approved', 'counted', 'locked', 'open', 'reopened', 'review_required'));

create or replace function public.set_cash_closure_review_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if abs(coalesce(new.difference, 0)) >= 0.01
     and (new.review_status is null or new.review_status = 'counted') then
    new.review_status := 'review_required';
  elsif new.review_status is null then
    new.review_status := 'counted';
  end if;

  return new;
end;
$$;

drop trigger if exists cash_closures_review_status on public.cash_closures;
create trigger cash_closures_review_status
before insert or update on public.cash_closures
for each row
execute function public.set_cash_closure_review_status();

create or replace function public.set_cash_shift_review_status()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  closure_difference numeric := 0;
begin
  if new.status = 'open' and (new.review_status is null or new.review_status = '') then
    new.review_status := 'open';
    return new;
  end if;

  if new.status = 'closed' and (new.review_status is null or new.review_status = 'open') then
    select coalesce(difference, 0)
    into closure_difference
    from public.cash_closures
    where id = new.closure_id;

    if abs(closure_difference) >= 0.01 then
      new.review_status := 'review_required';
      new.review_requested_at := coalesce(new.review_requested_at, new.closed_at, now());
      new.review_requested_by := coalesce(new.review_requested_by, new.closed_by);
    else
      new.review_status := 'counted';
      new.reviewed_at := coalesce(new.reviewed_at, new.closed_at, now());
      new.reviewed_by := coalesce(new.reviewed_by, new.closed_by);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists cash_shifts_review_status on public.cash_shifts;
create trigger cash_shifts_review_status
before insert or update on public.cash_shifts
for each row
execute function public.set_cash_shift_review_status();

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_permission_overrides',
      'admin_rpc_action_receipts',
      'admin_users',
      'approval_requests',
      'audit_events',
      'cash_closures',
      'cash_shifts',
      'digital_payment_ledger',
      'inventory_lots',
      'inventory_purchases',
      'operating_expenses',
      'order_claims',
      'orders',
      'products',
      'stock_movements'
    ]
    loop
      if to_regclass(format('public.%I', table_name)) is not null
         and not exists (
           select 1
           from pg_publication_tables
           where pubname = 'supabase_realtime'
             and schemaname = 'public'
             and tablename = table_name
         ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end $$;

insert into public.schema_migrations (version, name, source)
values ('038', 'realtime_permissions_ledger_cash_inventory_lots', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
