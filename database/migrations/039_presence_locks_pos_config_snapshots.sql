-- Live record locks, admin presence, POS receipts, barcode catalog fields,
-- remote admin config and historical report snapshots.

alter table public.products
add column if not exists barcode text;

create unique index if not exists products_store_barcode_unique_idx
on public.products(store_id, barcode)
where barcode is not null and barcode <> '';

create or replace view public.catalog_products as
select
  id,
  name,
  description,
  price,
  old_price,
  rating,
  sold_count,
  stock,
  min_stock,
  category_id,
  image_url,
  unit,
  tag,
  active,
  barcode,
  store_id
from public.products
where active = true
  and archived_at is null;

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
        'pos.sell',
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
        'pos.sell',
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

create table if not exists public.admin_presence (
  id text primary key,
  admin_email text not null,
  admin_name text,
  role text check (role in ('owner', 'seller', 'cashier', 'accountant', 'courier')),
  active_tab text not null,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  status text not null default 'active' check (status in ('active', 'idle')),
  device_id text,
  session_id text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_presence_seen_idx
on public.admin_presence(last_seen_at desc);

drop trigger if exists admin_presence_set_updated_at on public.admin_presence;
create trigger admin_presence_set_updated_at
before update on public.admin_presence
for each row
execute function public.set_updated_at();

alter table public.admin_presence enable row level security;
grant select, insert, update, delete on public.admin_presence to authenticated;

drop policy if exists "Admins can read admin presence" on public.admin_presence;
create policy "Admins can read admin presence"
on public.admin_presence for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier']));

drop policy if exists "Admins can upsert own presence" on public.admin_presence;
create policy "Admins can upsert own presence"
on public.admin_presence for all
to authenticated
using (
  public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier'])
  and lower(admin_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
)
with check (
  public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier'])
  and lower(admin_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

create table if not exists public.admin_record_locks (
  id text primary key,
  entity_type text not null check (entity_type in ('cash_closure', 'claim', 'order', 'product')),
  entity_id text not null,
  entity_label text,
  admin_email text not null,
  admin_name text,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  device_id text,
  session_id text,
  acquired_at timestamptz not null default now(),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists admin_record_locks_entity_idx
on public.admin_record_locks(entity_type, entity_id, expires_at desc);

create index if not exists admin_record_locks_admin_idx
on public.admin_record_locks(lower(admin_email), updated_at desc);

drop trigger if exists admin_record_locks_set_updated_at on public.admin_record_locks;
create trigger admin_record_locks_set_updated_at
before update on public.admin_record_locks
for each row
execute function public.set_updated_at();

alter table public.admin_record_locks enable row level security;
grant select, insert, update, delete on public.admin_record_locks to authenticated;

drop policy if exists "Admins can read record locks" on public.admin_record_locks;
create policy "Admins can read record locks"
on public.admin_record_locks for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier']));

drop policy if exists "Admins can manage own record locks" on public.admin_record_locks;
create policy "Admins can manage own record locks"
on public.admin_record_locks for all
to authenticated
using (
  public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier'])
  and lower(admin_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
)
with check (
  public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier'])
  and lower(admin_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

create table if not exists public.admin_remote_config (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  feature_flags jsonb not null default '{}'::jsonb,
  pricing_rules jsonb not null default '{}'::jsonb,
  cash_rules jsonb not null default '{}'::jsonb,
  alert_rules jsonb not null default '{}'::jsonb,
  business_hours jsonb not null default '{}'::jsonb,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists admin_remote_config_set_updated_at on public.admin_remote_config;
create trigger admin_remote_config_set_updated_at
before update on public.admin_remote_config
for each row
execute function public.set_updated_at();

drop trigger if exists admin_remote_config_admin_audit on public.admin_remote_config;
create trigger admin_remote_config_admin_audit
after insert or update or delete on public.admin_remote_config
for each row
execute function public.record_admin_table_audit_event();

alter table public.admin_remote_config enable row level security;
grant select, insert, update, delete on public.admin_remote_config to authenticated;

drop policy if exists "Admins can read remote config" on public.admin_remote_config;
create policy "Admins can read remote config"
on public.admin_remote_config for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant', 'courier']));

drop policy if exists "Owners can manage remote config" on public.admin_remote_config;
create policy "Owners can manage remote config"
on public.admin_remote_config for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

insert into public.admin_remote_config (
  id,
  store_id,
  feature_flags,
  pricing_rules,
  cash_rules,
  alert_rules,
  business_hours,
  updated_by
)
values (
  'config-main',
  'main',
  '{"pos_quick_sale": true, "barcode_scanning": true, "live_record_locks": true, "presence_center": true, "historical_report_snapshots": true}'::jsonb,
  '{"minimumMarginRate": 0.22}'::jsonb,
  '{"cashDifferenceReviewAmount": 1, "requireOpenShiftForPos": true}'::jsonb,
  '{"criticalStockThreshold": 2, "lowStockThreshold": 5, "staleLockMinutes": 2}'::jsonb,
  '{"open": "08:00", "close": "21:00", "timezone": "America/Lima"}'::jsonb,
  'migration'
)
on conflict (id) do nothing;

create table if not exists public.pos_receipts (
  id text primary key,
  order_id text not null,
  receipt_number text not null,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  cashier_email text not null,
  payment_method text not null check (payment_method in ('Efectivo', 'Yape', 'Plin')),
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  total numeric(10, 2) not null check (total >= 0),
  paid_amount numeric(10, 2) not null check (paid_amount >= 0),
  change_due numeric(10, 2) not null default 0 check (change_due >= 0),
  item_count integer not null default 0 check (item_count >= 0),
  lines jsonb not null default '[]'::jsonb,
  sold_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists pos_receipts_store_sold_idx
on public.pos_receipts(store_id, sold_at desc);

alter table public.pos_receipts enable row level security;
grant select, insert on public.pos_receipts to authenticated;

drop policy if exists "POS receipts are readable by finance admins" on public.pos_receipts;
create policy "POS receipts are readable by finance admins"
on public.pos_receipts for select
to authenticated
using (public.has_admin_permission('orders.read') or public.has_admin_permission('cash.manage') or public.has_admin_permission('reports.view'));

drop policy if exists "POS sellers can insert receipts" on public.pos_receipts;
create policy "POS sellers can insert receipts"
on public.pos_receipts for insert
to authenticated
with check (public.has_admin_permission('pos.sell'));

create table if not exists public.report_snapshots (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  period text not null check (period in ('daily', 'weekly')),
  period_start date not null,
  period_end date not null,
  generated_at timestamptz not null default now(),
  metrics jsonb not null default '{}'::jsonb,
  source_counts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists report_snapshots_store_period_idx
on public.report_snapshots(store_id, period, period_start desc);

alter table public.report_snapshots enable row level security;
grant select, insert on public.report_snapshots to authenticated;

drop policy if exists "Report snapshots are readable by report admins" on public.report_snapshots;
create policy "Report snapshots are readable by report admins"
on public.report_snapshots for select
to authenticated
using (public.has_admin_permission('reports.view') or public.has_admin_permission('cash.manage'));

drop policy if exists "Report admins can create snapshots" on public.report_snapshots;
create policy "Report admins can create snapshots"
on public.report_snapshots for insert
to authenticated
with check (public.has_admin_permission('reports.view') or public.has_admin_permission('cash.manage'));

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_presence',
      'admin_record_locks',
      'admin_remote_config',
      'pos_receipts',
      'report_snapshots'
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
values ('039', 'presence_locks_pos_config_snapshots', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
