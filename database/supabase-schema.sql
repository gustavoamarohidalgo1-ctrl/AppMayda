create extension if not exists pgcrypto;

create table if not exists public.stores (
  id text primary key,
  name text not null,
  address text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.stores (id, name, status)
values ('main', 'Mayda Principal', 'active')
on conflict (id) do update
set name = excluded.name,
    status = excluded.status;

create or replace function public.normalize_store_id(store_id_input text)
returns text
language sql
immutable
as $$
  select coalesce(nullif(lower(regexp_replace(trim(coalesce(store_id_input, '')), '[^a-z0-9_-]+', '-', 'g')), ''), 'main')
$$;

create table if not exists public.categories (
  id text primary key,
  name text not null,
  accent text not null default '#1f2a2e',
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  name text not null,
  description text not null default '',
  cost numeric(10, 2) check (cost is null or cost >= 0),
  price numeric(10, 2) not null check (price >= 0),
  old_price numeric(10, 2) check (old_price is null or old_price >= 0),
  rating numeric(3, 2) check (rating is null or (rating >= 0 and rating <= 5)),
  sold_count integer not null default 0 check (sold_count >= 0),
  stock integer not null default 0 check (stock >= 0),
  min_stock integer not null default 5 check (min_stock >= 0),
  category_id text references public.categories(id) on delete set null,
  image_url text not null default '',
  unit text not null default 'unidad',
  tag text,
  active boolean not null default true,
  archived_at timestamptz,
  archived_by text,
  archive_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products
add column if not exists store_id text not null default 'main' references public.stores(id) on update cascade;

alter table public.products
add column if not exists min_stock integer not null default 5 check (min_stock >= 0);

alter table public.products
add column if not exists cost numeric(10, 2) check (cost is null or cost >= 0);

alter table public.products
add column if not exists archived_at timestamptz,
add column if not exists archived_by text,
add column if not exists archive_reason text;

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
  store_id
from public.products
where active = true
  and archived_at is null;

create table if not exists public.orders (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  customer_name text not null,
  customer_phone text not null,
  customer_address text not null default '',
  address_reference text not null default '',
  delivery_zone_id text not null default 'standard',
  delivery_window text not null default 'Lo antes posible',
  note text,
  delivery_method text not null check (delivery_method in ('delivery', 'pickup')),
  payment_method text not null check (payment_method in ('Efectivo', 'Yape', 'Plin')),
  payment_timing text not null default 'onDelivery' check (payment_timing in ('now', 'onDelivery')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'review_required', 'verified', 'rejected', 'refunded')),
  payment_operation_number text,
  payment_proof_image_url text,
  payment_proof_submitted_at timestamptz,
  subtotal numeric(10, 2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(10, 2) not null default 0 check (discount_amount >= 0),
  delivery_fee numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  total numeric(10, 2) not null check (total >= 0),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'ready', 'delivered', 'cancelled')),
  courier_email text,
  internal_note text,
  estimated_delivery_at timestamptz,
  created_at timestamptz not null default now(),
  client_created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders
add column if not exists store_id text not null default 'main' references public.stores(id) on update cascade;

alter table public.orders
add column if not exists address_reference text not null default '';

alter table public.orders
add column if not exists subtotal numeric(10, 2) not null default 0 check (subtotal >= 0);

alter table public.orders
add column if not exists discount_amount numeric(10, 2) not null default 0 check (discount_amount >= 0);

alter table public.orders
add column if not exists delivery_fee numeric(10, 2) not null default 0 check (delivery_fee >= 0);

alter table public.orders
add column if not exists delivery_zone_id text not null default 'standard';

alter table public.orders
add column if not exists delivery_window text not null default 'Lo antes posible';

alter table public.orders
add column if not exists payment_timing text not null default 'onDelivery' check (payment_timing in ('now', 'onDelivery'));

alter table public.orders
add column if not exists payment_status text not null default 'pending' check (payment_status in ('pending', 'review_required', 'verified', 'rejected', 'refunded'));

alter table public.orders
add column if not exists payment_operation_number text;

alter table public.orders
add column if not exists payment_proof_image_url text;

alter table public.orders
add column if not exists payment_proof_submitted_at timestamptz;

alter table public.orders
add column if not exists courier_email text;

alter table public.orders
add column if not exists internal_note text;

alter table public.orders
add column if not exists estimated_delivery_at timestamptz;

alter table public.orders
add column if not exists client_created_at timestamptz not null default now();

create table if not exists public.order_items (
  id bigint generated by default as identity primary key,
  order_id text not null references public.orders(id) on delete cascade,
  product_id text references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  price numeric(10, 2) not null check (price >= 0)
);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'main' references public.stores(id) on update cascade,
  order_id text not null references public.orders(id) on delete cascade,
  previous_status text check (previous_status is null or previous_status in ('pending', 'confirmed', 'ready', 'delivered', 'cancelled')),
  next_status text not null check (next_status in ('pending', 'confirmed', 'ready', 'delivered', 'cancelled')),
  actor_email text not null default '',
  source text not null default 'status_changed',
  changed_at timestamptz not null default now()
);

create table if not exists public.order_courier_history (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'main' references public.stores(id) on update cascade,
  order_id text not null references public.orders(id) on delete cascade,
  previous_courier_email text,
  next_courier_email text,
  actor_email text not null default '',
  source text not null default 'courier_changed',
  changed_at timestamptz not null default now()
);

create table if not exists public.order_payment_history (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'main' references public.stores(id) on update cascade,
  order_id text not null references public.orders(id) on delete cascade,
  previous_payment_status text check (previous_payment_status is null or previous_payment_status in ('pending', 'review_required', 'verified', 'rejected', 'refunded')),
  next_payment_status text not null check (next_payment_status in ('pending', 'review_required', 'verified', 'rejected', 'refunded')),
  actor_email text not null default '',
  note text not null default '',
  source text not null default 'payment_changed',
  changed_at timestamptz not null default now()
);

create table if not exists public.order_claims (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  order_id text not null,
  customer_name text not null,
  customer_phone text not null,
  reason text not null check (reason in ('wrong_product', 'missing_item', 'damaged_product', 'delayed_delivery', 'payment_issue', 'other')),
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved', 'rejected')),
  total numeric(10, 2) not null default 0 check (total >= 0),
  note text,
  photo_uri text,
  assigned_to text,
  due_at timestamptz,
  resolved_at timestamptz,
  created_by text,
  impact jsonb not null default '{}'::jsonb,
  compensation jsonb,
  contact_history jsonb,
  return_refund_workflow jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    values (
      'payment-proofs',
      'payment-proofs',
      false,
      5242880,
      array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']::text[]
    )
    on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

    insert into storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    values (
      'product-images',
      'product-images',
      true,
      5242880,
      array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']::text[]
    )
    on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

create table if not exists public.admin_users (
  email text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  role text not null default 'owner' check (role in ('owner', 'seller', 'cashier', 'courier', 'accountant')),
  created_at timestamptz not null default now()
);

alter table public.admin_users
add column if not exists store_id text not null default 'main' references public.stores(id) on update cascade;

alter table public.admin_users
add column if not exists role text not null default 'owner' check (role in ('owner', 'seller', 'cashier', 'courier', 'accountant'));

create table if not exists public.approval_requests (
  id text primary key,
  target_id text not null,
  action text not null,
  title text not null default '',
  detail text not null default '',
  status text not null default 'pending_owner' check (status in ('approved', 'blocked', 'pending_owner', 'rejected')),
  requested_by text not null default '',
  requested_role text not null default '',
  reason text not null default '',
  requirement jsonb not null default '{}'::jsonb,
  evidence jsonb not null default '{}'::jsonb,
  approved_at timestamptz,
  approved_by text,
  rejected_at timestamptz,
  rejected_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'main' references public.stores(id) on update cascade,
  product_id text references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null,
  previous_stock integer not null check (previous_stock >= 0),
  next_stock integer not null check (next_stock >= 0),
  movement_type text not null check (movement_type in ('entry', 'adjustment', 'sale', 'restore')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'main' references public.stores(id) on update cascade,
  actor_email text not null default '',
  action text not null,
  entity_type text not null,
  entity_id text not null,
  detail text not null default '',
  device_id text not null default '',
  session_id text,
  metadata jsonb not null default '{}'::jsonb,
  risk_level text not null default 'normal',
  created_at timestamptz not null default now()
);

create table if not exists public.admin_backup_runs (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'main' references public.stores(id) on update cascade,
  reason text not null default 'manual',
  status text not null default 'completed' check (status in ('completed', 'failed')),
  actor_email text not null default '',
  device_id text not null default '',
  app_version text not null default '',
  summary jsonb not null default '{}'::jsonb,
  payload jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create table if not exists public.app_error_events (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'main' references public.stores(id) on update cascade,
  app_surface text not null check (app_surface in ('admin', 'customer')),
  app_version text not null default '',
  screen text not null default '',
  action text not null default '',
  entity_type text not null default '',
  entity_id text not null default '',
  actor_email text not null default '',
  device_id text not null default '',
  session_id text,
  message text not null,
  stack text,
  severity text not null default 'error' check (severity in ('warning', 'error', 'fatal')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_rpc_action_receipts (
  client_action_id text primary key,
  action text not null,
  actor_email text not null default '',
  entity_type text not null,
  entity_id text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.rpc_rate_limits (
  bucket text not null,
  subject_hash text not null,
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  last_seen_at timestamptz not null default now(),
  primary key (bucket, subject_hash, window_start)
);

create table if not exists public.rpc_rate_limit_alerts (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  subject_hash text not null,
  window_start timestamptz not null,
  observed_count integer not null check (observed_count > 0),
  max_requests integer not null check (max_requests > 0),
  window_seconds integer not null check (window_seconds > 0),
  status text not null default 'open' check (status in ('open', 'acknowledged')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (bucket, subject_hash, window_start)
);

create table if not exists public.external_alert_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id text not null,
  channel text not null check (channel in ('email', 'slack', 'webhook', 'whatsapp')),
  status text not null check (status in ('sent', 'failed', 'skipped')),
  response_status integer,
  error_message text,
  actor_email text not null default '',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.operational_alert_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  alert_source text not null check (alert_source in ('dashboard', 'health', 'notification')),
  alert_id text not null,
  alert_key text not null,
  status text not null check (status in ('reviewed', 'resolved', 'ignored')),
  note text not null default '',
  actor_email text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (alert_source, alert_key)
);

create table if not exists public.operational_alert_events (
  id uuid primary key default gen_random_uuid(),
  alert_source text not null check (alert_source in ('dashboard', 'health', 'notification')),
  alert_id text not null,
  alert_key text not null,
  title text not null,
  detail text not null default '',
  severity text not null check (severity in ('green', 'yellow', 'red', 'low', 'medium', 'high')),
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved', 'ignored')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  occurrence_count integer not null default 1 check (occurrence_count >= 1),
  last_notified_at timestamptz,
  acknowledged_by text,
  acknowledged_at timestamptz,
  acknowledgement_note text not null default '',
  closed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (alert_source, alert_key)
);

create table if not exists public.operational_health_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'health-cron',
  status text not null default 'running' check (status in ('running', 'ok', 'warning', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  open_issue_count integer not null default 0 check (open_issue_count >= 0),
  notified_issue_count integer not null default 0 check (notified_issue_count >= 0),
  sent_count integer not null default 0 check (sent_count >= 0),
  closed_stale_count integer not null default 0 check (closed_stale_count >= 0),
  channels text[] not null default '{}',
  issues jsonb not null default '[]'::jsonb,
  deliveries jsonb not null default '[]'::jsonb,
  errors jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.schema_migrations (
  version text primary key check (version ~ '^[0-9]{3}$'),
  name text not null,
  checksum text,
  source text not null default 'migration' check (source in ('bootstrap', 'migration', 'manual')),
  applied_at timestamptz not null default now()
);

create table if not exists public.promotion_settings (
  id text primary key default 'main',
  banner_title text not null default 'Ofertas listas para hoy',
  banner_text text not null default 'Ahorra en productos esenciales y confirma tu pedido por WhatsApp.',
  coupon jsonb not null default '{"active": true, "code": "MAYDA5", "discountAmount": 5, "minAmount": 45}'::jsonb,
  offer_schedule jsonb not null default '{"active": true, "label": "Campana vigente", "startDate": "", "endDate": ""}'::jsonb,
  featured_product_ids text[] not null default '{}',
  offer_product_ids text[] not null default '{}',
  combos jsonb not null default '[]'::jsonb,
  whatsapp_templates jsonb not null default '{
    "nuevo": "Hola {nombre}, soy de {negocio}. Gracias por tu primera compra. Si necesitas reponer algo, te atendemos por aqui{cuponTexto}.",
    "inactivo": "Hola {nombre}, soy de {negocio}. Hace unos dias no compras con nosotros y queremos ayudarte con tu siguiente pedido{cuponTexto}.",
    "frecuente": "Hola {nombre}, soy de {negocio}. Ya tenemos novedades para tu proximo pedido, incluyendo {producto}{cuponTexto}.",
    "alto_valor": "Hola {nombre}, soy de {negocio}. Gracias por confiar tanto en nosotros. Hoy tenemos una seleccion especial para ti{cuponTexto}."
  }'::jsonb,
  inactive_customer_promotion jsonb not null default '{"active": true, "minDaysInactive": 21}'::jsonb,
  weekly_campaigns jsonb not null default '[
    { "id": "weekly-inactivos", "active": true, "dayOfWeek": 1, "segment": "inactivo", "title": "Recuperar inactivos" },
    { "id": "weekly-frecuentes", "active": true, "dayOfWeek": 3, "segment": "frecuente", "title": "Recompra frecuentes" },
    { "id": "weekly-alto-valor", "active": true, "dayOfWeek": 5, "segment": "alto_valor", "title": "Clientes alto valor" },
    { "id": "weekly-nuevos", "active": false, "dayOfWeek": 6, "segment": "nuevo", "title": "Bienvenida nuevos" }
  ]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.promotion_settings
add column if not exists offer_schedule jsonb not null default '{"active": true, "label": "Campana vigente", "startDate": "", "endDate": ""}'::jsonb;

alter table public.promotion_settings
add column if not exists whatsapp_templates jsonb not null default '{
  "nuevo": "Hola {nombre}, soy de {negocio}. Gracias por tu primera compra. Si necesitas reponer algo, te atendemos por aqui{cuponTexto}.",
  "inactivo": "Hola {nombre}, soy de {negocio}. Hace unos dias no compras con nosotros y queremos ayudarte con tu siguiente pedido{cuponTexto}.",
  "frecuente": "Hola {nombre}, soy de {negocio}. Ya tenemos novedades para tu proximo pedido, incluyendo {producto}{cuponTexto}.",
  "alto_valor": "Hola {nombre}, soy de {negocio}. Gracias por confiar tanto en nosotros. Hoy tenemos una seleccion especial para ti{cuponTexto}."
}'::jsonb;

alter table public.promotion_settings
add column if not exists inactive_customer_promotion jsonb not null default '{"active": true, "minDaysInactive": 21}'::jsonb;

alter table public.promotion_settings
add column if not exists weekly_campaigns jsonb not null default '[
  { "id": "weekly-inactivos", "active": true, "dayOfWeek": 1, "segment": "inactivo", "title": "Recuperar inactivos" },
  { "id": "weekly-frecuentes", "active": true, "dayOfWeek": 3, "segment": "frecuente", "title": "Recompra frecuentes" },
  { "id": "weekly-alto-valor", "active": true, "dayOfWeek": 5, "segment": "alto_valor", "title": "Clientes alto valor" },
  { "id": "weekly-nuevos", "active": false, "dayOfWeek": 6, "segment": "nuevo", "title": "Bienvenida nuevos" }
]'::jsonb;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists stores_set_updated_at on public.stores;
create trigger stores_set_updated_at
before update on public.stores
for each row
execute function public.set_updated_at();

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
before update on public.products
for each row
execute function public.set_updated_at();

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
before update on public.orders
for each row
execute function public.set_updated_at();

drop trigger if exists promotion_settings_set_updated_at on public.promotion_settings;
create trigger promotion_settings_set_updated_at
before update on public.promotion_settings
for each row
execute function public.set_updated_at();

drop trigger if exists approval_requests_set_updated_at on public.approval_requests;
create trigger approval_requests_set_updated_at
before update on public.approval_requests
for each row
execute function public.set_updated_at();

drop trigger if exists order_claims_set_updated_at on public.order_claims;
create trigger order_claims_set_updated_at
before update on public.order_claims
for each row
execute function public.set_updated_at();

create or replace function public.validate_order_status_transition()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  if old.status = 'pending' and new.status in ('confirmed', 'cancelled') then
    return new;
  end if;

  if old.status = 'confirmed' and new.status in ('ready', 'cancelled') then
    return new;
  end if;

  if old.status = 'ready' and new.status in ('delivered', 'cancelled') then
    return new;
  end if;

  raise exception 'invalid_order_status_transition';
end;
$$;

drop trigger if exists orders_validate_status_transition on public.orders;
create trigger orders_validate_status_transition
before update of status on public.orders
for each row
execute function public.validate_order_status_transition();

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

create or replace function public.validate_order_payment_operation_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.payment_operation_number := nullif(trim(coalesce(new.payment_operation_number, '')), '');

  if new.payment_operation_number is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('payment_operation:' || new.payment_method || ':' || new.payment_operation_number));

  if exists (
    select 1
    from public.orders
    where orders.payment_method = new.payment_method
      and orders.payment_operation_number = new.payment_operation_number
      and orders.id <> new.id
  ) then
    raise exception 'duplicate_payment_operation_number';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_validate_payment_operation_number on public.orders;
create trigger orders_validate_payment_operation_number
before insert or update of payment_method, payment_operation_number on public.orders
for each row
execute function public.validate_order_payment_operation_number();

create or replace function public.validate_order_payment_proof_path()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_path text := nullif(trim(coalesce(new.payment_proof_image_url, '')), '');
  safe_order_path text := substr(regexp_replace(new.id, '[^a-zA-Z0-9_-]', '-', 'g'), 1, 80);
begin
  if normalized_path is null then
    new.payment_proof_image_url := null;
    return new;
  end if;

  if normalized_path like '/%'
    or normalized_path like '%://%'
    or position('/' in normalized_path) = 0
    or normalized_path !~ '^[a-zA-Z0-9._~!$&''()*+,;=:@/-]+$' then
    raise exception 'invalid_payment_proof_path';
  end if;

  if split_part(normalized_path, '/', 1) <> safe_order_path then
    raise exception 'payment_proof_order_mismatch';
  end if;

  new.payment_proof_image_url := normalized_path;
  return new;
end;
$$;

drop trigger if exists orders_validate_payment_proof_path on public.orders;
create trigger orders_validate_payment_proof_path
before insert or update of payment_proof_image_url on public.orders
for each row
execute function public.validate_order_payment_proof_path();

create or replace function public.get_rpc_rate_limit_subject(fallback_input text default '')
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  raw_headers text := current_setting('request.headers', true);
  headers jsonb := '{}'::jsonb;
  client_subject text := null;
  forwarded_for text := null;
  real_ip text := null;
  fallback_subject text := nullif(trim(coalesce(fallback_input, '')), '');
begin
  if nullif(raw_headers, '') is not null then
    begin
      headers := raw_headers::jsonb;
    exception
      when others then
        headers := '{}'::jsonb;
    end;
  end if;

  client_subject := nullif(trim(coalesce(
    headers ->> 'x-appmayda-client-id',
    headers ->> 'X-AppMayda-Client-Id',
    headers ->> 'x-device-id',
    headers ->> 'X-Device-Id',
    ''
  )), '');
  forwarded_for := nullif(trim(split_part(coalesce(
    headers ->> 'x-forwarded-for',
    headers ->> 'X-Forwarded-For',
    ''
  ), ',', 1)), '');
  real_ip := nullif(trim(coalesce(
    headers ->> 'cf-connecting-ip',
    headers ->> 'CF-Connecting-IP',
    headers ->> 'x-real-ip',
    headers ->> 'X-Real-IP',
    ''
  )), '');

  return coalesce(client_subject, forwarded_for, real_ip, fallback_subject, 'anonymous');
end;
$$;

create or replace function public.assert_rpc_rate_limit(
  bucket_input text,
  subject_input text,
  max_requests integer default 20,
  window_seconds integer default 60
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  effective_bucket text := regexp_replace(lower(coalesce(nullif(trim(bucket_input), ''), 'rpc')), '[^a-z0-9_.:-]+', '-', 'g');
  effective_max_requests integer := greatest(coalesce(max_requests, 1), 1);
  effective_window_seconds integer := greatest(coalesce(window_seconds, 60), 1);
  effective_subject text := lower(coalesce(nullif(trim(subject_input), ''), 'anonymous'));
  request_window_start timestamptz := to_timestamp(
    floor(extract(epoch from now()) / effective_window_seconds) * effective_window_seconds
  );
  subject_hash_value text := encode(digest(effective_bucket || ':' || effective_subject, 'sha256'), 'hex');
  next_count integer := 0;
begin
  insert into public.rpc_rate_limits (
    bucket,
    subject_hash,
    window_start,
    request_count,
    last_seen_at
  )
  values (
    effective_bucket,
    subject_hash_value,
    request_window_start,
    1,
    now()
  )
  on conflict (bucket, subject_hash, window_start) do update
  set request_count = public.rpc_rate_limits.request_count + 1,
      last_seen_at = now()
  returning request_count into next_count;

  if next_count > effective_max_requests then
    raise exception 'rpc_rate_limit_exceeded'
      using detail = effective_bucket,
            hint = 'Wait before retrying this public action.';
  end if;

  if next_count >= effective_max_requests then
    insert into public.rpc_rate_limit_alerts (
      bucket,
      subject_hash,
      window_start,
      observed_count,
      max_requests,
      window_seconds,
      last_seen_at
    )
    values (
      effective_bucket,
      subject_hash_value,
      request_window_start,
      next_count,
      effective_max_requests,
      effective_window_seconds,
      now()
    )
    on conflict (bucket, subject_hash, window_start) do update
    set observed_count = greatest(public.rpc_rate_limit_alerts.observed_count, excluded.observed_count),
        max_requests = excluded.max_requests,
        window_seconds = excluded.window_seconds,
        last_seen_at = now();
  end if;

  if random() < 0.01 then
    delete from public.rpc_rate_limits
    where last_seen_at < now() - interval '24 hours';
  end if;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where email = auth.jwt() ->> 'email'
  );
$$;

create or replace function public.admin_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select admin_users.role
  from public.admin_users
  where admin_users.email = auth.jwt() ->> 'email'
  limit 1;
$$;

create or replace function public.has_admin_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.admin_role() = any(allowed_roles), false);
$$;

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

create or replace function public.record_server_audit_event(
  action_input text,
  entity_type_input text,
  entity_id_input text,
  detail_input text default '',
  metadata_input jsonb default '{}'::jsonb,
  risk_level_input text default 'normal'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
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
    action_input,
    entity_type_input,
    entity_id_input,
    coalesce(detail_input, ''),
    'server-rpc',
    null,
    coalesce(metadata_input, '{}'::jsonb),
    case when risk_level_input = 'high' then 'high' else 'normal' end
  );
end;
$$;

create or replace function public.claim_admin_rpc_action(
  client_action_id_input text,
  action_input text,
  entity_type_input text,
  entity_id_input text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_action public.admin_rpc_action_receipts%rowtype;
  normalized_client_action_id text := nullif(trim(coalesce(client_action_id_input, '')), '');
begin
  if normalized_client_action_id is null then
    return true;
  end if;

  begin
    insert into public.admin_rpc_action_receipts (
      client_action_id,
      action,
      actor_email,
      entity_type,
      entity_id
    )
    values (
      normalized_client_action_id,
      action_input,
      coalesce(nullif(auth.jwt() ->> 'email', ''), 'server'),
      entity_type_input,
      entity_id_input
    );

    return true;
  exception
    when unique_violation then
      select *
      into existing_action
      from public.admin_rpc_action_receipts
      where client_action_id = normalized_client_action_id;
  end;

  if existing_action.action = action_input
    and existing_action.entity_type = entity_type_input
    and existing_action.entity_id = entity_id_input then
    return false;
  end if;

  raise exception 'client_action_id_conflict';
end;
$$;

create or replace function public.apply_order_item_inventory()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.product_id is null then
    return new;
  end if;

  update public.products
  set stock = stock - new.quantity,
      sold_count = sold_count + new.quantity,
      updated_at = now()
  where id = new.product_id
    and stock >= new.quantity;

  if not found then
    raise exception 'not_enough_stock';
  end if;

  insert into public.stock_movements (
    store_id,
    product_id,
    product_name,
    quantity,
    previous_stock,
    next_stock,
    movement_type,
    reason
  )
  select
    products.store_id,
    new.product_id,
    new.product_name,
    -new.quantity,
    products.stock + new.quantity,
    products.stock,
    'sale',
    'Stock reservado ' || new.order_id
  from public.products
  where products.id = new.product_id;

  return new;
end;
$$;

drop trigger if exists order_items_apply_inventory on public.order_items;
create trigger order_items_apply_inventory
after insert on public.order_items
for each row
execute function public.apply_order_item_inventory();

create or replace function public.restore_inventory_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status in ('pending', 'confirmed', 'ready') then
    update public.products
    set stock = products.stock + order_items.quantity,
        sold_count = greatest(products.sold_count - order_items.quantity, 0),
        updated_at = now()
    from public.order_items
    where order_items.order_id = new.id
      and order_items.product_id = products.id;

    insert into public.stock_movements (
      store_id,
      product_id,
      product_name,
      quantity,
      previous_stock,
      next_stock,
      movement_type,
      reason
    )
    select
      new.store_id,
      order_items.product_id,
      order_items.product_name,
      order_items.quantity,
      products.stock - order_items.quantity,
      products.stock,
      'restore',
      'Pedido cancelado ' || new.id
    from public.order_items
    join public.products on products.id = order_items.product_id
    where order_items.order_id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists orders_restore_inventory_on_cancel on public.orders;
create trigger orders_restore_inventory_on_cancel
after update of status on public.orders
for each row
execute function public.restore_inventory_on_cancel();

drop function if exists public.get_customer_order_status(text, text);
create or replace function public.get_customer_order_status(
  order_id_input text,
  phone_input text
)
returns table (
  id text,
  store_id text,
  created_at timestamptz,
  client_created_at timestamptz,
  customer_name text,
  customer_phone text,
  customer_address text,
  address_reference text,
  delivery_zone_id text,
  delivery_window text,
  note text,
  delivery_method text,
  payment_method text,
  payment_timing text,
  payment_status text,
  payment_operation_number text,
  payment_proof_image_url text,
  payment_proof_submitted_at timestamptz,
  status text,
  subtotal numeric,
  discount_amount numeric,
  delivery_fee numeric,
  total numeric,
  items jsonb
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.assert_rpc_rate_limit(
    'get_customer_order_status',
    public.get_rpc_rate_limit_subject(regexp_replace(coalesce(phone_input, ''), '\D', '', 'g')),
    30,
    60
  );

  return query
  select
    orders.id,
    orders.store_id,
    orders.created_at,
    orders.client_created_at,
    orders.customer_name,
    orders.customer_phone,
    orders.customer_address,
    orders.address_reference,
    orders.delivery_zone_id,
    orders.delivery_window,
    orders.note,
    orders.delivery_method,
    orders.payment_method,
    orders.payment_timing,
    orders.payment_status,
    orders.payment_operation_number,
    orders.payment_proof_image_url,
    orders.payment_proof_submitted_at,
    orders.status,
    orders.subtotal,
    orders.discount_amount,
    orders.delivery_fee,
    orders.total,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'product_id', order_items.product_id,
          'product_name', order_items.product_name,
          'quantity', order_items.quantity,
          'price', order_items.price
        )
        order by order_items.id
      ) filter (where order_items.id is not null),
      '[]'::jsonb
    ) as items
  from public.orders
  left join public.order_items on order_items.order_id = orders.id
  where orders.id = order_id_input
    and regexp_replace(orders.customer_phone, '\D', '', 'g') = regexp_replace(phone_input, '\D', '', 'g')
  group by orders.id;
end;
$$;

drop function if exists public.create_customer_order(jsonb);
create or replace function public.create_customer_order(order_input jsonb)
returns table (
  id text,
  store_id text,
  created_at timestamptz,
  client_created_at timestamptz,
  customer_name text,
  customer_phone text,
  customer_address text,
  address_reference text,
  delivery_zone_id text,
  delivery_window text,
  note text,
  delivery_method text,
  payment_method text,
  payment_timing text,
  payment_status text,
  payment_operation_number text,
  payment_proof_image_url text,
  payment_proof_submitted_at timestamptz,
  status text,
  total numeric,
  subtotal numeric,
  discount_amount numeric,
  delivery_fee numeric,
  items jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  coupon_active boolean := false;
  coupon_discount numeric(10, 2) := 0;
  coupon_min_amount numeric(10, 2) := 0;
  coupon_settings jsonb := '{}'::jsonb;
  expected_delivery_fee numeric(10, 2) := 0;
  item_count integer := 0;
  matched_count integer := 0;
  next_order_id text := nullif(order_input ->> 'id', '');
  order_subtotal numeric(10, 2) := 0;
  order_total numeric(10, 2) := 0;
  requested_store_id text := public.normalize_store_id(order_input ->> 'store_id');
  requested_delivery_method text := coalesce(order_input ->> 'delivery_method', '');
  requested_delivery_fee numeric(10, 2) := greatest(coalesce(nullif(order_input ->> 'delivery_fee', '')::numeric, 0), 0);
  requested_delivery_zone_id text := nullif(trim(coalesce(order_input ->> 'delivery_zone_id', '')), '');
  requested_delivery_window text := coalesce(nullif(trim(coalesce(order_input ->> 'delivery_window', '')), ''), 'Lo antes posible');
  requested_payment_timing text := coalesce(nullif(trim(coalesce(order_input ->> 'payment_timing', '')), ''), 'onDelivery');
  requested_payment_status text := coalesce(nullif(trim(coalesce(order_input ->> 'payment_status', '')), ''), 'pending');
  requested_payment_operation_number text := nullif(trim(coalesce(order_input ->> 'payment_operation_number', '')), '');
  requested_payment_proof_image_url text := nullif(trim(coalesce(order_input ->> 'payment_proof_image_url', '')), '');
  requested_payment_proof_submitted_at timestamptz := nullif(order_input ->> 'payment_proof_submitted_at', '')::timestamptz;
  requested_coupon_code text := nullif(upper(trim(coalesce(order_input ->> 'coupon_code', ''))), '');
  requested_discount numeric(10, 2) := greatest(coalesce(nullif(order_input ->> 'discount_amount', '')::numeric, 0), 0);
  stored_coupon_code text := '';
begin
  perform public.assert_rpc_rate_limit(
    'create_customer_order',
    public.get_rpc_rate_limit_subject(regexp_replace(coalesce(order_input ->> 'customer_phone', ''), '\D', '', 'g')),
    8,
    60
  );

  if next_order_id is not null and exists (select 1 from public.orders where orders.id = next_order_id) then
    return query
    select
      orders.id,
      orders.store_id,
      orders.created_at,
      orders.client_created_at,
      orders.customer_name,
      orders.customer_phone,
      orders.customer_address,
      orders.address_reference,
      orders.delivery_zone_id,
      orders.delivery_window,
      orders.note,
      orders.delivery_method,
      orders.payment_method,
      orders.payment_timing,
      orders.payment_status,
      orders.payment_operation_number,
      orders.payment_proof_image_url,
      orders.payment_proof_submitted_at,
      orders.status,
      orders.total,
      orders.subtotal,
      orders.discount_amount,
      orders.delivery_fee,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'product_id', order_items.product_id,
            'product_name', order_items.product_name,
            'quantity', order_items.quantity,
            'price', order_items.price
          )
          order by order_items.id
        ) filter (where order_items.id is not null),
        '[]'::jsonb
      ) as items
    from public.orders
    left join public.order_items on order_items.order_id = orders.id
    where orders.id = next_order_id
      and regexp_replace(orders.customer_phone, '\D', '', 'g') = regexp_replace(coalesce(order_input ->> 'customer_phone', ''), '\D', '', 'g')
      and orders.store_id = requested_store_id
    group by orders.id;

    if found then
      return;
    end if;

    raise exception 'duplicate_order_id';
  end if;

  if next_order_id is null then
    next_order_id := 'MYD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  end if;

  if length(trim(coalesce(order_input ->> 'customer_name', ''))) < 2 then
    raise exception 'invalid_customer_name';
  end if;

  if length(regexp_replace(coalesce(order_input ->> 'customer_phone', ''), '\D', '', 'g')) < 9 then
    raise exception 'invalid_customer_phone';
  end if;

  if requested_delivery_method not in ('delivery', 'pickup') then
    raise exception 'invalid_delivery_method';
  end if;

  if requested_delivery_method = 'delivery' then
    requested_delivery_zone_id := coalesce(requested_delivery_zone_id, 'standard');

    if requested_delivery_zone_id not in ('near', 'standard', 'extended') then
      raise exception 'invalid_delivery_zone';
    end if;
  else
    requested_delivery_zone_id := 'pickup';
  end if;

  if coalesce(order_input ->> 'payment_method', '') not in ('Efectivo', 'Yape', 'Plin') then
    raise exception 'invalid_payment_method';
  end if;

  if requested_payment_timing not in ('now', 'onDelivery') then
    raise exception 'invalid_payment_timing';
  end if;

  if requested_payment_status <> 'pending' then
    raise exception 'invalid_payment_status';
  end if;

  with input_items as (
    select
      item.product_id,
      sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(coalesce(order_input -> 'items', '[]'::jsonb)) as item(product_id text, quantity integer)
    where item.product_id is not null
      and item.quantity > 0
    group by item.product_id
  )
  select count(*) into item_count
  from input_items;

  if item_count = 0 then
    raise exception 'invalid_order_items';
  end if;

  with input_items as (
    select
      item.product_id,
      sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(coalesce(order_input -> 'items', '[]'::jsonb)) as item(product_id text, quantity integer)
    where item.product_id is not null
      and item.quantity > 0
    group by item.product_id
  ),
  priced_items as (
    select
      products.id,
      products.price,
      input_items.quantity
    from input_items
    join public.products on products.id = input_items.product_id
    where products.active = true
      and products.store_id = requested_store_id
  )
  select count(*), coalesce(sum(price * quantity), 0)
  into matched_count, order_subtotal
  from priced_items;

  if matched_count <> item_count then
    raise exception 'invalid_product';
  end if;

  if requested_discount > 0 or requested_coupon_code is not null then
    select promotion_settings.coupon
    into coupon_settings
    from public.promotion_settings
    where promotion_settings.id = 'main';

    coupon_active := coalesce((coupon_settings ->> 'active')::boolean, false);
    coupon_discount := coalesce((coupon_settings ->> 'discountAmount')::numeric, 0);
    coupon_min_amount := coalesce((coupon_settings ->> 'minAmount')::numeric, 0);
    stored_coupon_code := upper(trim(coalesce(coupon_settings ->> 'code', '')));

    if
      not coupon_active or
      requested_coupon_code is null or
      requested_coupon_code <> stored_coupon_code or
      order_subtotal < coupon_min_amount
    then
      raise exception 'invalid_discount';
    end if;

    requested_discount := least(coupon_discount, order_subtotal);
  else
    requested_discount := 0;
  end if;

  if requested_delivery_method = 'delivery' then
    expected_delivery_fee := case requested_delivery_zone_id
      when 'near' then case when greatest(order_subtotal - requested_discount, 0) >= 70 then 0 else 3 end
      when 'standard' then case when greatest(order_subtotal - requested_discount, 0) >= 95 then 0 else 5 end
      when 'extended' then case when greatest(order_subtotal - requested_discount, 0) >= 140 then 0 else 8 end
      else 5
    end;
  else
    expected_delivery_fee := 0;
  end if;

  requested_delivery_fee := expected_delivery_fee;

  order_total := greatest(order_subtotal - requested_discount + requested_delivery_fee, 0);

  insert into public.orders (
    id,
    store_id,
    client_created_at,
    customer_name,
    customer_phone,
    customer_address,
    address_reference,
    delivery_zone_id,
    delivery_window,
    note,
    delivery_method,
    payment_method,
    payment_timing,
    payment_status,
    payment_operation_number,
    payment_proof_image_url,
    payment_proof_submitted_at,
    subtotal,
    discount_amount,
    delivery_fee,
    total,
    status
  )
  values (
    next_order_id,
    requested_store_id,
    coalesce(nullif(order_input ->> 'created_at', '')::timestamptz, now()),
    trim(order_input ->> 'customer_name'),
    trim(order_input ->> 'customer_phone'),
    trim(coalesce(order_input ->> 'customer_address', '')),
    trim(coalesce(order_input ->> 'address_reference', '')),
    requested_delivery_zone_id,
    requested_delivery_window,
    nullif(trim(coalesce(order_input ->> 'note', '')), ''),
    requested_delivery_method,
    order_input ->> 'payment_method',
    requested_payment_timing,
    requested_payment_status,
    requested_payment_operation_number,
    requested_payment_proof_image_url,
    case
      when requested_payment_operation_number is not null or requested_payment_proof_image_url is not null
        then coalesce(requested_payment_proof_submitted_at, now())
      else null
    end,
    order_subtotal,
    requested_discount,
    requested_delivery_fee,
    order_total,
    'pending'
  );

  with input_items as (
    select
      item.product_id,
      sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(coalesce(order_input -> 'items', '[]'::jsonb)) as item(product_id text, quantity integer)
    where item.product_id is not null
      and item.quantity > 0
    group by item.product_id
  )
  insert into public.order_items (
    order_id,
    product_id,
    product_name,
    quantity,
    price
  )
  select
    next_order_id,
    products.id,
    products.name,
    input_items.quantity,
    products.price
  from input_items
  join public.products on products.id = input_items.product_id
  where products.active = true
    and products.store_id = requested_store_id;

  return query
  select
    orders.id,
    orders.store_id,
    orders.created_at,
    orders.client_created_at,
    orders.customer_name,
    orders.customer_phone,
    orders.customer_address,
    orders.address_reference,
    orders.delivery_zone_id,
    orders.delivery_window,
    orders.note,
    orders.delivery_method,
    orders.payment_method,
    orders.payment_timing,
    orders.payment_status,
    orders.payment_operation_number,
    orders.payment_proof_image_url,
    orders.payment_proof_submitted_at,
    orders.status,
    orders.total,
    orders.subtotal,
    orders.discount_amount,
    orders.delivery_fee,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'product_id', order_items.product_id,
          'product_name', order_items.product_name,
          'quantity', order_items.quantity,
          'price', order_items.price
        )
        order by order_items.id
      ) filter (where order_items.id is not null),
      '[]'::jsonb
    ) as items
  from public.orders
  left join public.order_items on order_items.order_id = orders.id
  where orders.id = next_order_id
  group by orders.id;
end;
$$;

drop function if exists public.attach_customer_payment_proof(text, text, text, timestamptz);
create or replace function public.attach_customer_payment_proof(
  order_id_input text,
  phone_input text,
  payment_proof_image_url_input text,
  payment_proof_submitted_at_input timestamptz default now()
)
returns table (
  id text,
  payment_proof_image_url text,
  payment_proof_submitted_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_path text := nullif(trim(coalesce(payment_proof_image_url_input, '')), '');
  safe_order_path text := '';
  target_order public.orders%rowtype;
begin
  perform public.assert_rpc_rate_limit(
    'attach_customer_payment_proof',
    public.get_rpc_rate_limit_subject(regexp_replace(coalesce(phone_input, ''), '\D', '', 'g')),
    12,
    60
  );

  perform set_config('appmayda.admin_rpc', 'true', true);

  if normalized_path is null then
    raise exception 'invalid_payment_proof_path';
  end if;

  if normalized_path like '/%'
    or normalized_path like '%://%'
    or position('/' in normalized_path) = 0
    or normalized_path !~ '^[a-zA-Z0-9._~!$&''()*+,;=:@/-]+$' then
    raise exception 'invalid_payment_proof_path';
  end if;

  select *
  into target_order
  from public.orders
  where orders.id = trim(coalesce(order_id_input, ''))
    and regexp_replace(orders.customer_phone, '\D', '', 'g') = regexp_replace(coalesce(phone_input, ''), '\D', '', 'g')
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  if target_order.payment_method = 'Efectivo' then
    raise exception 'payment_proof_not_required';
  end if;

  safe_order_path := substr(regexp_replace(target_order.id, '[^a-zA-Z0-9_-]', '-', 'g'), 1, 80);

  if split_part(normalized_path, '/', 1) <> safe_order_path then
    raise exception 'payment_proof_order_mismatch';
  end if;

  if target_order.payment_proof_image_url is not null
    and target_order.payment_proof_image_url <> normalized_path then
    raise exception 'payment_proof_already_attached';
  end if;

  return query
  update public.orders
  set payment_proof_image_url = normalized_path,
      payment_proof_submitted_at = coalesce(payment_proof_submitted_at_input, target_order.payment_proof_submitted_at, now())
  where orders.id = target_order.id
  returning orders.id, orders.payment_proof_image_url, orders.payment_proof_submitted_at;
end;
$$;

grant execute on function public.get_customer_order_status(text, text) to anon, authenticated;
grant execute on function public.create_customer_order(jsonb) to anon, authenticated;
grant execute on function public.attach_customer_payment_proof(text, text, text, timestamptz) to anon, authenticated;
grant execute on function public.has_admin_permission(text) to authenticated;
grant select, delete on public.rpc_rate_limits to authenticated;
grant select on public.rpc_rate_limit_alerts to authenticated;
grant update (status) on public.rpc_rate_limit_alerts to authenticated;
grant select on public.external_alert_deliveries to authenticated;
grant select, insert, update on public.operational_alert_acknowledgements to authenticated;
grant select, insert, update on public.operational_alert_events to authenticated;
grant select on public.operational_health_runs to authenticated;
grant select on public.schema_migrations to authenticated;
grant select on public.stores to anon, authenticated;
grant select, insert, update on public.approval_requests to authenticated;
grant select, insert, update on public.order_claims to authenticated;
create table if not exists public.cash_closures (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  business_date date not null,
  shift_id text,
  opened_at timestamptz,
  opened_by text,
  expected_total numeric(10, 2) not null default 0 check (expected_total >= 0),
  counted_total numeric(10, 2) not null default 0 check (counted_total >= 0),
  difference numeric(10, 2) not null default 0,
  difference_reason text not null default '',
  payments jsonb not null default '[]'::jsonb,
  snapshot jsonb not null default '{}'::jsonb,
  notes text not null default '',
  closed_by text,
  closed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cash_closures
add column if not exists store_id text not null default 'main' references public.stores(id) on update cascade;

alter table public.cash_closures
drop constraint if exists cash_closures_business_date_key;

create table if not exists public.cash_shifts (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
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

alter table public.cash_shifts
add column if not exists store_id text not null default 'main' references public.stores(id) on update cascade;

create table if not exists public.digital_payment_ledger (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  method text not null check (method in ('Yape', 'Plin')),
  expected_amount numeric(10, 2) not null default 0 check (expected_amount >= 0),
  received_amount numeric(10, 2) not null default 0 check (received_amount >= 0),
  refund_amount numeric(10, 2) not null default 0 check (refund_amount >= 0),
  operation_number text,
  proof_path text,
  status text not null default 'pending' check (status in ('pending', 'review_required', 'approved', 'rejected', 'refunded')),
  reconciliation_day date not null,
  submitted_at timestamptz,
  reviewed_by text,
  reviewed_at timestamptz,
  issues jsonb not null default '[]'::jsonb,
  audit_trail jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update on public.digital_payment_ledger to authenticated;

create table if not exists public.inventory_purchases (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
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
  store_id text not null default 'main' references public.stores(id) on update cascade,
  display_name text,
  note text,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.operating_expenses (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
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

grant select, insert, update on public.operating_expenses to authenticated;

drop trigger if exists cash_closures_set_updated_at on public.cash_closures;
create trigger cash_closures_set_updated_at
before update on public.cash_closures
for each row
execute function public.set_updated_at();

drop trigger if exists cash_shifts_set_updated_at on public.cash_shifts;
create trigger cash_shifts_set_updated_at
before update on public.cash_shifts
for each row
execute function public.set_updated_at();

drop trigger if exists digital_payment_ledger_set_updated_at on public.digital_payment_ledger;
create trigger digital_payment_ledger_set_updated_at
before update on public.digital_payment_ledger
for each row
execute function public.set_updated_at();

drop trigger if exists operating_expenses_set_updated_at on public.operating_expenses;
create trigger operating_expenses_set_updated_at
before update on public.operating_expenses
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

drop trigger if exists operational_alert_acknowledgements_set_updated_at on public.operational_alert_acknowledgements;
create trigger operational_alert_acknowledgements_set_updated_at
before update on public.operational_alert_acknowledgements
for each row
execute function public.set_updated_at();

drop trigger if exists operational_alert_events_set_updated_at on public.operational_alert_events;
create trigger operational_alert_events_set_updated_at
before update on public.operational_alert_events
for each row
execute function public.set_updated_at();

drop trigger if exists operational_health_runs_set_updated_at on public.operational_health_runs;
create trigger operational_health_runs_set_updated_at
before update on public.operational_health_runs
for each row
execute function public.set_updated_at();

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

create or replace function public.cancel_order(
  order_id_input text,
  client_action_id_input text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.change_order_status(order_id_input, 'cancelled', client_action_id_input);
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

create or replace function public.adjust_stock(
  product_id_input text,
  quantity_delta integer,
  reason_input text,
  client_action_id_input text default null
)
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
  perform set_config('appmayda.admin_rpc', 'true', true);

  if not public.has_admin_permission('product.stock.write') then
    raise exception 'insufficient_admin_permission';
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

  if not public.claim_admin_rpc_action(
    client_action_id_input,
    'stock_adjusted',
    'stock',
    product_id_input
  ) then
    return target_product;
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
    store_id,
    product_id,
    product_name,
    quantity,
    previous_stock,
    next_stock,
    movement_type,
    reason
  )
  values (
    target_product.store_id,
    target_product.id,
    target_product.name,
    real_quantity,
    target_product.stock,
    next_stock,
    case when real_quantity > 0 then 'entry' else 'adjustment' end,
    coalesce(nullif(trim(reason_input), ''), 'Ajuste admin')
  );

  perform public.record_server_audit_event(
    'stock_adjusted',
    'stock',
    target_product.id,
    coalesce(nullif(trim(reason_input), ''), 'Ajuste admin'),
    jsonb_build_object(
      'product_name', target_product.name,
      'quantity_delta', real_quantity,
      'previous_stock', target_product.stock,
      'next_stock', next_stock
    ),
    case when real_quantity < 0 then 'high' else 'normal' end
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
  next_store_id text := public.normalize_store_id(closure_input ->> 'store_id');
  requested_closure_id text := nullif(trim(coalesce(closure_input ->> 'id', '')), '');
  next_closure_id text := coalesce(
    requested_closure_id,
    case
      when next_store_id = 'main' then 'cash-' || next_business_date::text
      else 'cash-' || next_store_id || '-' || next_business_date::text
    end
  );
  next_shift_id text := coalesce(
    nullif(trim(coalesce(closure_input ->> 'shift_id', '')), ''),
    'shift-' || next_store_id || '-' || next_business_date::text || '-server'
  );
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
    store_id,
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
    next_store_id,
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
  on conflict (store_id, business_date) do update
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
    store_id,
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
    next_store_id,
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
  set store_id = excluded.store_id,
      status = 'closed',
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
      'store_id', saved_closure.store_id,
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

create or replace function public.run_privacy_retention_cleanup(retention_input jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  app_error_days integer := greatest(coalesce(nullif(retention_input ->> 'app_error_days', '')::integer, 30), 1);
  audit_days integer := greatest(coalesce(nullif(retention_input ->> 'audit_days', '')::integer, 365), 30);
  backup_days integer := greatest(coalesce(nullif(retention_input ->> 'backup_days', '')::integer, 45), 1);
  payment_history_days integer := greatest(coalesce(nullif(retention_input ->> 'payment_history_days', '')::integer, 365), 30);
  payment_proof_days integer := greatest(coalesce(nullif(retention_input ->> 'payment_proof_days', '')::integer, 180), 30);
  app_error_cutoff timestamptz := now() - make_interval(days => app_error_days);
  audit_cutoff timestamptz := now() - make_interval(days => audit_days);
  backup_cutoff timestamptz := now() - make_interval(days => backup_days);
  payment_history_cutoff timestamptz := now() - make_interval(days => payment_history_days);
  payment_proof_cutoff timestamptz := now() - make_interval(days => payment_proof_days);
  app_error_deleted integer := 0;
  audit_deleted integer := 0;
  backup_deleted integer := 0;
  order_payment_history_deleted integer := 0;
  order_proofs_redacted integer := 0;
  redacted_proof_paths text[] := '{}';
  storage_orphan_proofs_deleted integer := 0;
  storage_proofs_deleted integer := 0;
begin
  perform set_config('appmayda.admin_rpc', 'true', true);

  if not public.has_admin_role(array['owner']) then
    raise exception 'insufficient_admin_role';
  end if;

  delete from public.app_error_events
  where created_at < app_error_cutoff;
  get diagnostics app_error_deleted = row_count;

  delete from public.admin_backup_runs
  where coalesce(expires_at, created_at) < backup_cutoff;
  get diagnostics backup_deleted = row_count;

  delete from public.audit_events
  where created_at < audit_cutoff;
  get diagnostics audit_deleted = row_count;

  delete from public.order_payment_history
  where changed_at < payment_history_cutoff;
  get diagnostics order_payment_history_deleted = row_count;

  with target_order_proofs as (
    select id, payment_proof_image_url
    from public.orders
    where payment_proof_image_url is not null
      and coalesce(payment_proof_submitted_at, created_at) < payment_proof_cutoff
      and status in ('delivered', 'cancelled')
      and payment_status in ('verified', 'rejected', 'refunded')
  ),
  redacted_orders as (
    update public.orders orders
    set payment_proof_image_url = null
    from target_order_proofs target
    where orders.id = target.id
    returning target.payment_proof_image_url
  )
  select
    coalesce(array_agg(payment_proof_image_url), array[]::text[]),
    count(*)::integer
  into redacted_proof_paths, order_proofs_redacted
  from redacted_orders;

  if to_regclass('storage.objects') is not null and array_length(redacted_proof_paths, 1) > 0 then
    execute $delete_storage$
      delete from storage.objects
      where bucket_id = 'payment-proofs'
        and name = any($1)
        and created_at < $2
    $delete_storage$
    using redacted_proof_paths, payment_proof_cutoff;
    get diagnostics storage_proofs_deleted = row_count;
  end if;

  if to_regclass('storage.objects') is not null then
    execute $delete_orphan_storage$
      delete from storage.objects storage_object
      where storage_object.bucket_id = 'payment-proofs'
        and storage_object.created_at < $1
        and not exists (
          select 1
          from public.orders
          where orders.payment_proof_image_url = storage_object.name
        )
    $delete_orphan_storage$
    using payment_proof_cutoff;
    get diagnostics storage_orphan_proofs_deleted = row_count;
  end if;

  perform public.record_server_audit_event(
    'privacy_retention_cleanup',
    'report',
    'privacy',
    'Retencion y privacidad ejecutada',
    jsonb_build_object(
      'app_error_deleted', app_error_deleted,
      'audit_deleted', audit_deleted,
      'backup_deleted', backup_deleted,
      'order_payment_history_deleted', order_payment_history_deleted,
      'order_proofs_redacted', order_proofs_redacted,
      'storage_orphan_proofs_deleted', storage_orphan_proofs_deleted,
      'storage_proofs_deleted', storage_proofs_deleted,
      'policy', retention_input
    ),
    'high'
  );

  return jsonb_build_object(
    'app_error_deleted', app_error_deleted,
    'audit_deleted', audit_deleted,
    'backup_deleted', backup_deleted,
    'order_payment_history_deleted', order_payment_history_deleted,
    'order_proofs_redacted', order_proofs_redacted,
    'storage_orphan_proofs_deleted', storage_orphan_proofs_deleted,
    'storage_proofs_deleted', storage_proofs_deleted
  );
end;
$$;

create or replace function public.update_product_patch(
  product_id_input text,
  expected_updated_at_input timestamptz,
  patch_input jsonb
)
returns public.products
language plpgsql
security definer
set search_path = public
as $$
declare
  target_product public.products%rowtype;
  updated_product public.products%rowtype;
begin
  perform set_config('appmayda.admin_rpc', 'true', true);

  if not public.has_admin_permission('product.basic.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  if (patch_input ? 'price' or patch_input ? 'cost' or patch_input ? 'old_price')
    and not public.has_admin_permission('product.price.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  if (patch_input ? 'min_stock') and not public.has_admin_permission('product.stock.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  if (
      patch_input ? 'active'
      or patch_input ? 'archived_at'
      or patch_input ? 'archived_by'
      or patch_input ? 'archive_reason'
    )
    and not public.has_admin_permission('product.visibility.write') then
    raise exception 'insufficient_admin_permission';
  end if;

  select *
  into target_product
  from public.products
  where id = product_id_input
  for update;

  if not found then
    raise exception 'product_not_found';
  end if;

  if expected_updated_at_input is not null and target_product.updated_at <> expected_updated_at_input then
    raise exception 'product_changed_since_loaded';
  end if;

  update public.products
  set
    active = case when patch_input ? 'active' then (patch_input ->> 'active')::boolean else active end,
    archived_at = case when patch_input ? 'archived_at' then nullif(patch_input ->> 'archived_at', '')::timestamptz else archived_at end,
    archived_by = case when patch_input ? 'archived_by' then nullif(trim(coalesce(patch_input ->> 'archived_by', '')), '') else archived_by end,
    archive_reason = case when patch_input ? 'archive_reason' then nullif(trim(coalesce(patch_input ->> 'archive_reason', '')), '') else archive_reason end,
    category_id = case when patch_input ? 'category_id' then nullif(patch_input ->> 'category_id', '') else category_id end,
    cost = case when patch_input ? 'cost' then nullif(patch_input ->> 'cost', '')::numeric else cost end,
    description = case when patch_input ? 'description' then coalesce(patch_input ->> 'description', '') else description end,
    image_url = case when patch_input ? 'image_url' then coalesce(patch_input ->> 'image_url', '') else image_url end,
    min_stock = case when patch_input ? 'min_stock' then greatest((patch_input ->> 'min_stock')::integer, 0) else min_stock end,
    name = case when patch_input ? 'name' then nullif(trim(patch_input ->> 'name'), '') else name end,
    old_price = case when patch_input ? 'old_price' then nullif(patch_input ->> 'old_price', '')::numeric else old_price end,
    price = case when patch_input ? 'price' then greatest((patch_input ->> 'price')::numeric, 0) else price end,
    tag = case when patch_input ? 'tag' then nullif(trim(coalesce(patch_input ->> 'tag', '')), '') else tag end,
    unit = case when patch_input ? 'unit' then coalesce(nullif(trim(patch_input ->> 'unit'), ''), 'unidad') else unit end,
    updated_at = now()
  where id = product_id_input
  returning * into updated_product;

  return updated_product;
end;
$$;

create or replace function public.record_purchase_restock(purchase_input jsonb)
returns public.inventory_purchases
language plpgsql
security definer
set search_path = public
as $$
declare
  next_stock integer := 0;
  purchase_quantity integer := greatest(coalesce((purchase_input ->> 'quantity')::integer, 0), 0);
  saved_purchase public.inventory_purchases%rowtype;
  target_product public.products%rowtype;
begin
  perform set_config('appmayda.admin_rpc', 'true', true);

  if not public.has_admin_role(array['owner', 'seller']) then
    raise exception 'insufficient_admin_role';
  end if;

  if purchase_quantity <= 0 then
    raise exception 'invalid_purchase_quantity';
  end if;

  select *
  into saved_purchase
  from public.inventory_purchases
  where id = purchase_input ->> 'id';

  if found then
    return saved_purchase;
  end if;

  select *
  into target_product
  from public.products
  where id = purchase_input ->> 'product_id'
  for update;

  if not found then
    raise exception 'product_not_found';
  end if;

  if not public.claim_admin_rpc_action(
    coalesce(purchase_input ->> 'client_action_id', purchase_input ->> 'id'),
    'purchase_restock_recorded',
    'stock',
    target_product.id
  ) then
    select *
    into saved_purchase
    from public.inventory_purchases
    where id = purchase_input ->> 'id';

    if found then
      return saved_purchase;
    end if;

    raise exception 'idempotent_action_result_not_found';
  end if;

  insert into public.inventory_purchases (
    id,
    store_id,
    product_id,
    product_name,
    supplier_name,
    quantity,
    unit_cost,
    note,
    created_by,
    created_at
  )
  values (
    coalesce(nullif(purchase_input ->> 'id', ''), 'purchase-' || target_product.id || '-' || extract(epoch from now())::text),
    target_product.store_id,
    target_product.id,
    coalesce(nullif(purchase_input ->> 'product_name', ''), target_product.name),
    coalesce(nullif(purchase_input ->> 'supplier_name', ''), 'Proveedor por definir'),
    purchase_quantity,
    greatest(coalesce((purchase_input ->> 'unit_cost')::numeric, 0), 0),
    nullif(purchase_input ->> 'note', ''),
    auth.jwt() ->> 'email',
    coalesce(nullif(purchase_input ->> 'created_at', '')::timestamptz, now())
  )
  on conflict (id) do nothing
  returning * into saved_purchase;

  if not found then
    select *
    into saved_purchase
    from public.inventory_purchases
    where id = purchase_input ->> 'id';

    return saved_purchase;
  end if;

  next_stock := target_product.stock + purchase_quantity;

  update public.products
  set stock = next_stock,
      updated_at = now()
  where id = target_product.id;

  insert into public.stock_movements (
    store_id,
    product_id,
    product_name,
    quantity,
    previous_stock,
    next_stock,
    movement_type,
    reason
  )
  values (
    target_product.store_id,
    target_product.id,
    target_product.name,
    purchase_quantity,
    target_product.stock,
    next_stock,
    'entry',
    coalesce(nullif(purchase_input ->> 'note', ''), 'Entrada de mercaderia')
  );

  perform public.record_server_audit_event(
    'purchase_restock_recorded',
    'stock',
    target_product.id,
    saved_purchase.id,
    jsonb_build_object(
      'purchase_id', saved_purchase.id,
      'product_name', target_product.name,
      'quantity', purchase_quantity,
      'unit_cost', saved_purchase.unit_cost,
      'supplier_name', saved_purchase.supplier_name,
      'previous_stock', target_product.stock,
      'next_stock', next_stock
    ),
    'normal'
  );

  return saved_purchase;
end;
$$;

create or replace function public.is_admin_rpc_context()
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(current_setting('appmayda.admin_rpc', true), '') = 'true';
$$;

create or replace function public.jsonb_changed_keys(old_data jsonb, new_data jsonb)
returns text[]
language plpgsql
immutable
set search_path = public
as $$
declare
  changed_keys text[] := '{}';
  key_name text;
begin
  for key_name in
    select key
    from (
      select jsonb_object_keys(coalesce(old_data, '{}'::jsonb)) as key
      union
      select jsonb_object_keys(coalesce(new_data, '{}'::jsonb)) as key
    ) keys
    order by key
  loop
    if (old_data -> key_name) is distinct from (new_data -> key_name) then
      changed_keys := array_append(changed_keys, key_name);
    end if;
  end loop;

  return changed_keys;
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
    when 'approval_requests' then 'report'
    when 'cash_closures' then 'report'
    when 'categories' then 'category'
    when 'digital_payment_ledger' then 'payment'
    when 'inventory_purchases' then 'stock'
    when 'order_claims' then 'order'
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
    when 'approval_requests' then coalesce(row_data ->> 'title', row_data ->> 'action', row_data ->> 'id', 'Solicitud de aprobacion')
    when 'cash_closures' then coalesce(row_data ->> 'business_date', row_data ->> 'id', 'Cierre de caja')
    when 'categories' then coalesce(row_data ->> 'name', row_data ->> 'id', 'Categoria')
    when 'digital_payment_ledger' then coalesce(row_data ->> 'order_id', row_data ->> 'id', 'Pago digital')
    when 'inventory_purchases' then coalesce(row_data ->> 'product_name', row_data ->> 'id', 'Compra')
    when 'order_claims' then coalesce(row_data ->> 'order_id', row_data ->> 'id', 'Reclamo')
    when 'orders' then coalesce(row_data ->> 'id', 'Pedido')
    when 'products' then coalesce(row_data ->> 'name', row_data ->> 'id', 'Producto')
    when 'promotion_settings' then coalesce(row_data ->> 'id', 'Promociones')
    when 'stock_movements' then coalesce(row_data ->> 'product_name', row_data ->> 'id', 'Movimiento de stock')
    else entity_id_value
  end;

  if array_length(changed_fields, 1) is not null then
    audit_detail := audit_detail || ' - campos: ' || array_to_string(changed_fields, ', ');
  end if;

  if tg_table_name in ('admin_users', 'approval_requests', 'cash_closures', 'digital_payment_ledger', 'order_claims')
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
    store_id,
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
    public.normalize_store_id(row_data ->> 'store_id'),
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

drop trigger if exists orders_guard_direct_admin_update on public.orders;
create trigger orders_guard_direct_admin_update
before update on public.orders
for each row
execute function public.guard_admin_order_direct_update();

drop trigger if exists admin_users_admin_audit on public.admin_users;
create trigger admin_users_admin_audit
after insert or update or delete on public.admin_users
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists approval_requests_admin_audit on public.approval_requests;
create trigger approval_requests_admin_audit
after insert or update or delete on public.approval_requests
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists cash_closures_admin_audit on public.cash_closures;
create trigger cash_closures_admin_audit
after insert or update or delete on public.cash_closures
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists categories_admin_audit on public.categories;
create trigger categories_admin_audit
after insert or update or delete on public.categories
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists inventory_purchases_admin_audit on public.inventory_purchases;
create trigger inventory_purchases_admin_audit
after insert or update or delete on public.inventory_purchases
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists order_claims_admin_audit on public.order_claims;
create trigger order_claims_admin_audit
after insert or update or delete on public.order_claims
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists orders_admin_audit on public.orders;
create trigger orders_admin_audit
after insert or update or delete on public.orders
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists products_admin_audit on public.products;
create trigger products_admin_audit
after insert or update or delete on public.products
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists promotion_settings_admin_audit on public.promotion_settings;
create trigger promotion_settings_admin_audit
after insert or update or delete on public.promotion_settings
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists stock_movements_admin_audit on public.stock_movements;
create trigger stock_movements_admin_audit
after insert or update or delete on public.stock_movements
for each row
execute function public.record_admin_table_audit_event();

drop trigger if exists digital_payment_ledger_admin_audit on public.digital_payment_ledger;
create trigger digital_payment_ledger_admin_audit
after insert or update or delete on public.digital_payment_ledger
for each row
execute function public.record_admin_table_audit_event();

create or replace function public.resolve_approval_request(
  request_id_input text,
  status_input text,
  actor_email_input text default null
)
returns setof public.approval_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_email_value text := coalesce(nullif(actor_email_input, ''), auth.jwt() ->> 'email', 'owner');
  target_request public.approval_requests%rowtype;
  updated_request public.approval_requests%rowtype;
begin
  if not public.has_admin_role(array['owner']) then
    raise exception 'insufficient_admin_permission';
  end if;

  if status_input not in ('approved', 'rejected') then
    raise exception 'invalid_approval_status';
  end if;

  select *
  into target_request
  from public.approval_requests
  where id = request_id_input
  for update;

  if not found then
    raise exception 'approval_request_not_found';
  end if;

  if target_request.status = 'blocked' and status_input = 'approved' then
    raise exception 'approval_request_blocked';
  end if;

  update public.approval_requests
  set
    approved_at = case when status_input = 'approved' then now() else approved_at end,
    approved_by = case when status_input = 'approved' then actor_email_value else approved_by end,
    rejected_at = case when status_input = 'rejected' then now() else rejected_at end,
    rejected_by = case when status_input = 'rejected' then actor_email_value else rejected_by end,
    status = status_input,
    updated_at = now()
  where id = request_id_input
  returning * into updated_request;

  insert into public.audit_events (
    store_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    detail,
    device_id,
    metadata,
    risk_level
  )
  values (
    'main',
    actor_email_value,
    case when status_input = 'approved' then 'approval_request_approved_rpc' else 'approval_request_rejected_rpc' end,
    'report',
    updated_request.target_id,
    coalesce(updated_request.title, updated_request.action, updated_request.id),
    'server-rpc',
    jsonb_build_object(
      'approval_request_id', updated_request.id,
      'approval_status', updated_request.status,
      'action', updated_request.action
    ),
    'high'
  );

  return next updated_request;
end;
$$;

create or replace function public.cleanup_orphan_product_images(max_age_hours_input integer default 24)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer := 0;
begin
  if not public.has_admin_permission('product.delete') then
    raise exception 'insufficient_admin_permission';
  end if;

  with deleted as (
    delete from storage.objects
    where bucket_id = 'product-images'
      and created_at < now() - make_interval(hours => greatest(max_age_hours_input, 1))
      and not exists (
        select 1
        from public.products
        where image_url like '%' || storage.objects.name
      )
    returning 1
  )
  select count(*) into deleted_count from deleted;

  insert into public.audit_events (
    store_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    detail,
    device_id,
    metadata,
    risk_level
  )
  values (
    'main',
    coalesce(auth.jwt() ->> 'email', 'server'),
    'product_images_orphan_cleanup',
    'product',
    'product-images',
    deleted_count || ' imagenes huerfanas eliminadas',
    'server-rpc',
    jsonb_build_object('deleted_count', deleted_count, 'max_age_hours', greatest(max_age_hours_input, 1)),
    'normal'
  );

  return deleted_count;
end;
$$;

revoke all on function public.record_server_audit_event(text, text, text, text, jsonb, text) from public;
revoke all on function public.claim_admin_rpc_action(text, text, text, text) from public;
revoke all on function public.get_rpc_rate_limit_subject(text) from public;
revoke all on function public.assert_rpc_rate_limit(text, text, integer, integer) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.get_rpc_rate_limit_subject(text) to service_role';
    execute 'grant execute on function public.assert_rpc_rate_limit(text, text, integer, integer) to service_role';
  end if;
end $$;

grant execute on function public.change_order_status(text, text, text) to authenticated;
grant execute on function public.cancel_order(text, text) to authenticated;
grant execute on function public.assign_courier(text, text, text) to authenticated;
grant execute on function public.change_order_payment_status(text, text, text, text) to authenticated;
grant execute on function public.adjust_stock(text, integer, text, text) to authenticated;
grant execute on function public.close_cash_day(jsonb) to authenticated;
grant execute on function public.run_privacy_retention_cleanup(jsonb) to authenticated;
grant execute on function public.update_product_patch(text, timestamptz, jsonb) to authenticated;
grant execute on function public.record_purchase_restock(jsonb) to authenticated;
grant execute on function public.resolve_approval_request(text, text, text) to authenticated;
grant execute on function public.cleanup_orphan_product_images(integer) to authenticated;

create index if not exists products_active_idx on public.products(active);
create index if not exists products_category_idx on public.products(category_id);
create index if not exists products_store_active_idx on public.products(store_id, active);
create index if not exists products_store_category_idx on public.products(store_id, category_id);
create index if not exists products_store_archived_idx on public.products(store_id, archived_at);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_client_created_at_idx on public.orders(client_created_at desc);
create index if not exists orders_store_created_at_idx on public.orders(store_id, created_at desc);
create index if not exists orders_store_status_idx on public.orders(store_id, status);
create index if not exists orders_store_payment_idx on public.orders(store_id, payment_method, payment_status);
create index if not exists orders_payment_operation_number_idx
on public.orders(payment_method, payment_operation_number)
where payment_operation_number is not null;
create index if not exists order_items_order_id_idx on public.order_items(order_id);
create index if not exists order_status_history_order_id_idx on public.order_status_history(order_id, changed_at desc);
create index if not exists order_status_history_changed_at_idx on public.order_status_history(changed_at desc);
create index if not exists order_courier_history_order_id_idx on public.order_courier_history(order_id, changed_at desc);
create index if not exists order_courier_history_changed_at_idx on public.order_courier_history(changed_at desc);
create index if not exists order_payment_history_order_id_idx on public.order_payment_history(order_id, changed_at desc);
create index if not exists order_payment_history_changed_at_idx on public.order_payment_history(changed_at desc);
create index if not exists order_claims_store_created_idx on public.order_claims(store_id, created_at desc);
create index if not exists order_claims_order_id_idx on public.order_claims(order_id);
create index if not exists order_claims_status_idx on public.order_claims(store_id, status);
create index if not exists order_claims_reason_idx on public.order_claims(store_id, reason);
create index if not exists stock_movements_created_at_idx on public.stock_movements(created_at desc);
create index if not exists stock_movements_product_id_idx on public.stock_movements(product_id);
create index if not exists stock_movements_store_created_at_idx on public.stock_movements(store_id, created_at desc);
create index if not exists audit_events_created_at_idx on public.audit_events(created_at desc);
create index if not exists audit_events_entity_idx on public.audit_events(entity_type, entity_id);
create index if not exists audit_events_device_id_idx on public.audit_events(device_id);
create index if not exists audit_events_risk_level_idx on public.audit_events(risk_level);
create index if not exists approval_requests_status_created_idx on public.approval_requests(status, created_at desc);
create index if not exists approval_requests_action_target_idx on public.approval_requests(action, target_id);
create index if not exists admin_backup_runs_created_at_idx on public.admin_backup_runs(created_at desc);
create index if not exists admin_backup_runs_expires_at_idx on public.admin_backup_runs(expires_at);
create index if not exists admin_backup_runs_reason_idx on public.admin_backup_runs(reason);
create index if not exists app_error_events_created_at_idx on public.app_error_events(created_at desc);
create index if not exists app_error_events_surface_idx on public.app_error_events(app_surface, created_at desc);
create index if not exists app_error_events_action_idx on public.app_error_events(action, created_at desc);
create index if not exists app_error_events_severity_idx on public.app_error_events(severity, created_at desc);
create index if not exists admin_rpc_action_receipts_created_at_idx on public.admin_rpc_action_receipts(created_at desc);
create index if not exists admin_rpc_action_receipts_entity_idx on public.admin_rpc_action_receipts(entity_type, entity_id);
create index if not exists rpc_rate_limits_last_seen_at_idx on public.rpc_rate_limits(last_seen_at);
create index if not exists rpc_rate_limits_bucket_window_idx on public.rpc_rate_limits(bucket, window_start desc);
create index if not exists rpc_rate_limit_alerts_status_idx on public.rpc_rate_limit_alerts(status, last_seen_at desc);
create index if not exists rpc_rate_limit_alerts_bucket_idx on public.rpc_rate_limit_alerts(bucket, last_seen_at desc);
create index if not exists external_alert_deliveries_created_at_idx on public.external_alert_deliveries(created_at desc);
create index if not exists external_alert_deliveries_notification_idx on public.external_alert_deliveries(notification_id, created_at desc);
create index if not exists operational_alert_acknowledgements_updated_at_idx on public.operational_alert_acknowledgements(updated_at desc);
create index if not exists operational_alert_acknowledgements_status_idx on public.operational_alert_acknowledgements(status, updated_at desc);
create index if not exists operational_alert_events_status_idx on public.operational_alert_events(status, last_seen_at desc);
create index if not exists operational_alert_events_source_key_idx on public.operational_alert_events(alert_source, alert_key);
create index if not exists operational_alert_events_last_notified_at_idx on public.operational_alert_events(last_notified_at desc);
create index if not exists operational_health_runs_started_at_idx on public.operational_health_runs(started_at desc);
create index if not exists operational_health_runs_status_idx on public.operational_health_runs(status, started_at desc);
create index if not exists operational_health_runs_finished_at_idx on public.operational_health_runs(finished_at desc);
create index if not exists schema_migrations_applied_at_idx on public.schema_migrations(applied_at desc);
create index if not exists admin_users_store_role_idx on public.admin_users(store_id, role);
create unique index if not exists cash_closures_store_business_date_key on public.cash_closures(store_id, business_date);
create index if not exists cash_shifts_store_business_date_idx on public.cash_shifts(store_id, business_date, status);
create unique index if not exists digital_payment_ledger_operation_unique_idx
on public.digital_payment_ledger(store_id, method, lower(trim(operation_number)))
where operation_number is not null and trim(operation_number) <> '';
create unique index if not exists digital_payment_ledger_proof_unique_idx
on public.digital_payment_ledger(store_id, lower(trim(proof_path)))
where proof_path is not null and trim(proof_path) <> '';
create index if not exists digital_payment_ledger_store_day_idx on public.digital_payment_ledger(store_id, reconciliation_day desc);
create index if not exists digital_payment_ledger_order_id_idx on public.digital_payment_ledger(order_id);
create index if not exists digital_payment_ledger_status_idx on public.digital_payment_ledger(store_id, status);

alter table public.categories enable row level security;
alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.order_courier_history enable row level security;
alter table public.order_payment_history enable row level security;
alter table public.order_claims enable row level security;
alter table public.admin_users enable row level security;
alter table public.approval_requests enable row level security;
alter table public.stock_movements enable row level security;
alter table public.audit_events enable row level security;
alter table public.admin_backup_runs enable row level security;
alter table public.app_error_events enable row level security;
alter table public.admin_rpc_action_receipts enable row level security;
alter table public.rpc_rate_limits enable row level security;
alter table public.rpc_rate_limit_alerts enable row level security;
alter table public.external_alert_deliveries enable row level security;
alter table public.operational_alert_acknowledgements enable row level security;
alter table public.operational_alert_events enable row level security;
alter table public.operational_health_runs enable row level security;
alter table public.schema_migrations enable row level security;
alter table public.promotion_settings enable row level security;
alter table public.cash_closures enable row level security;
alter table public.cash_shifts enable row level security;
alter table public.digital_payment_ledger enable row level security;
alter table public.operating_expenses enable row level security;
alter table public.inventory_purchases enable row level security;
alter table public.customer_profiles enable row level security;

revoke select on public.products from anon;
grant select on public.catalog_products to anon, authenticated;
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

drop policy if exists "Admins can read their own access row" on public.admin_users;
create policy "Admins can read their own access row"
on public.admin_users for select
to authenticated
using (email = auth.jwt() ->> 'email');

drop policy if exists "Approval requests are readable by admins" on public.approval_requests;
create policy "Approval requests are readable by admins"
on public.approval_requests for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Admins can create approval requests" on public.approval_requests;
create policy "Admins can create approval requests"
on public.approval_requests for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Owners can resolve approval requests" on public.approval_requests;
create policy "Owners can resolve approval requests"
on public.approval_requests for update
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

drop policy if exists "Stores are readable" on public.stores;
create policy "Stores are readable"
on public.stores for select
to anon, authenticated
using (status = 'active' or public.has_admin_role(array['owner']));

drop policy if exists "Owners can manage stores" on public.stores;
create policy "Owners can manage stores"
on public.stores for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

drop policy if exists "Categories are readable" on public.categories;
create policy "Categories are readable"
on public.categories for select
to anon, authenticated
using (true);

drop policy if exists "Products are readable" on public.products;

drop policy if exists "Promotion settings are readable" on public.promotion_settings;
create policy "Promotion settings are readable"
on public.promotion_settings for select
to anon, authenticated
using (true);

drop policy if exists "Orders can be created by customers" on public.orders;

drop policy if exists "Order items can be created by customers" on public.order_items;

drop policy if exists "Authenticated admins can manage categories" on public.categories;
drop policy if exists "Catalog managers can manage categories" on public.categories;
create policy "Catalog managers can manage categories"
on public.categories for all
to authenticated
using (public.has_admin_role(array['owner', 'seller']))
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Authenticated admins can manage products" on public.products;
drop policy if exists "Catalog managers can manage products" on public.products;
drop policy if exists "Catalog operators can read products" on public.products;
drop policy if exists "Owners can create products" on public.products;
drop policy if exists "Owners can update products directly" on public.products;
drop policy if exists "Owners can delete products" on public.products;
create policy "Catalog operators can read products"
on public.products for select
to authenticated
using (public.has_admin_permission('product.read'));

create policy "Owners can create products"
on public.products for insert
to authenticated
with check (public.has_admin_permission('product.create'));

create policy "Owners can update products directly"
on public.products for update
to authenticated
using (public.has_admin_permission('product.price.write'))
with check (public.has_admin_permission('product.price.write'));

create policy "Owners can delete products"
on public.products for delete
to authenticated
using (public.has_admin_permission('product.delete'));

drop policy if exists "Authenticated admins can manage orders" on public.orders;
drop policy if exists "Order operators can read orders" on public.orders;
create policy "Order operators can read orders"
on public.orders for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Order operators can update orders" on public.orders;
drop policy if exists "Order managers can update orders" on public.orders;
create policy "Order managers can update orders"
on public.orders for update
to authenticated
using (public.has_admin_role(array['owner', 'seller']))
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Authenticated admins can manage order items" on public.order_items;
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

drop policy if exists "Order claims are readable by admins" on public.order_claims;
create policy "Order claims are readable by admins"
on public.order_claims for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Order managers can create claims" on public.order_claims;
create policy "Order managers can create claims"
on public.order_claims for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Order managers can update claims" on public.order_claims;
create policy "Order managers can update claims"
on public.order_claims for update
to authenticated
using (public.has_admin_role(array['owner', 'seller']))
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Payment operators can read digital ledger" on public.digital_payment_ledger;
create policy "Payment operators can read digital ledger"
on public.digital_payment_ledger for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Payment operators can insert digital ledger" on public.digital_payment_ledger;
create policy "Payment operators can insert digital ledger"
on public.digital_payment_ledger for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller', 'cashier']));

drop policy if exists "Payment operators can update digital ledger" on public.digital_payment_ledger;
create policy "Payment operators can update digital ledger"
on public.digital_payment_ledger for update
to authenticated
using (public.has_admin_role(array['owner', 'cashier', 'accountant']))
with check (public.has_admin_role(array['owner', 'cashier', 'accountant']));

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Customers can upload payment proofs" on storage.objects';
    execute 'drop policy if exists "Payment proofs are readable" on storage.objects';
    execute 'drop policy if exists "Payment proofs are readable by admins" on storage.objects';
    execute 'drop policy if exists "Product images are publicly readable" on storage.objects';
    execute 'drop policy if exists "Catalog managers can upload product images" on storage.objects';
    execute 'drop policy if exists "Catalog managers can update product images" on storage.objects';
    execute 'drop policy if exists "Catalog managers can delete product images" on storage.objects';
    execute 'create policy "Payment proofs are readable by admins" on storage.objects for select to authenticated using (bucket_id = ''payment-proofs'' and public.has_admin_role(array[''owner'', ''seller'', ''cashier'']))';
    execute 'create policy "Product images are publicly readable" on storage.objects for select to anon, authenticated using (bucket_id = ''product-images'')';
    execute 'create policy "Catalog managers can upload product images" on storage.objects for insert to authenticated with check (bucket_id = ''product-images'' and public.has_admin_permission(''product.basic.write''))';
    execute 'create policy "Catalog managers can update product images" on storage.objects for update to authenticated using (bucket_id = ''product-images'' and public.has_admin_permission(''product.basic.write'')) with check (bucket_id = ''product-images'' and public.has_admin_permission(''product.basic.write''))';
    execute 'create policy "Catalog managers can delete product images" on storage.objects for delete to authenticated using (bucket_id = ''product-images'' and public.has_admin_permission(''product.delete''))';
  end if;
end $$;

drop policy if exists "Authenticated admins can manage stock movements" on public.stock_movements;
drop policy if exists "Catalog managers can manage stock movements" on public.stock_movements;
drop policy if exists "Stock managers can insert stock movements" on public.stock_movements;
drop policy if exists "Stock managers can read stock movements" on public.stock_movements;
create policy "Stock managers can read stock movements"
on public.stock_movements for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']));

create policy "Stock managers can insert stock movements"
on public.stock_movements for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Authenticated admins can manage audit events" on public.audit_events;
drop policy if exists "Admins can manage audit events" on public.audit_events;
drop policy if exists "Admins can insert audit events" on public.audit_events;
drop policy if exists "Admins can read audit events" on public.audit_events;
create policy "Admins can read audit events"
on public.audit_events for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

create policy "Admins can insert audit events"
on public.audit_events for insert
to authenticated
with check (
  public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant'])
  and actor_email = (auth.jwt() ->> 'email')
);

drop policy if exists "Owners can read backup runs" on public.admin_backup_runs;
create policy "Owners can read backup runs"
on public.admin_backup_runs for select
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Owners can insert backup runs" on public.admin_backup_runs;
create policy "Owners can insert backup runs"
on public.admin_backup_runs for insert
to authenticated
with check (
  public.has_admin_role(array['owner'])
  and actor_email = (auth.jwt() ->> 'email')
);

drop policy if exists "Owners can prune backup runs" on public.admin_backup_runs;
create policy "Owners can prune backup runs"
on public.admin_backup_runs for delete
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Owners can read rpc rate limits" on public.rpc_rate_limits;
create policy "Owners can read rpc rate limits"
on public.rpc_rate_limits for select
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Owners can prune rpc rate limits" on public.rpc_rate_limits;
create policy "Owners can prune rpc rate limits"
on public.rpc_rate_limits for delete
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Owners can read rpc rate limit alerts" on public.rpc_rate_limit_alerts;
create policy "Owners can read rpc rate limit alerts"
on public.rpc_rate_limit_alerts for select
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Owners can acknowledge rpc rate limit alerts" on public.rpc_rate_limit_alerts;
create policy "Owners can acknowledge rpc rate limit alerts"
on public.rpc_rate_limit_alerts for update
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

drop policy if exists "Owners can read external alert deliveries" on public.external_alert_deliveries;
create policy "Owners can read external alert deliveries"
on public.external_alert_deliveries for select
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Admins can read operational alert acknowledgements" on public.operational_alert_acknowledgements;
create policy "Admins can read operational alert acknowledgements"
on public.operational_alert_acknowledgements for select
to authenticated
using (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Admins can insert operational alert acknowledgements" on public.operational_alert_acknowledgements;
create policy "Admins can insert operational alert acknowledgements"
on public.operational_alert_acknowledgements for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Admins can update operational alert acknowledgements" on public.operational_alert_acknowledgements;
create policy "Admins can update operational alert acknowledgements"
on public.operational_alert_acknowledgements for update
to authenticated
using (public.has_admin_role(array['owner', 'seller']))
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Admins can read operational alert events" on public.operational_alert_events;
create policy "Admins can read operational alert events"
on public.operational_alert_events for select
to authenticated
using (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Admins can insert operational alert events" on public.operational_alert_events;
create policy "Admins can insert operational alert events"
on public.operational_alert_events for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Admins can update operational alert events" on public.operational_alert_events;
create policy "Admins can update operational alert events"
on public.operational_alert_events for update
to authenticated
using (public.has_admin_role(array['owner', 'seller']))
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Admins can read operational health runs" on public.operational_health_runs;
create policy "Admins can read operational health runs"
on public.operational_health_runs for select
to authenticated
using (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Owners can read schema migrations" on public.schema_migrations;
create policy "Owners can read schema migrations"
on public.schema_migrations for select
to authenticated
using (public.has_admin_role(array['owner']));

drop policy if exists "Admins can read app error events" on public.app_error_events;
create policy "Admins can read app error events"
on public.app_error_events for select
to authenticated
using (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Apps can insert error events" on public.app_error_events;
create policy "Apps can insert error events"
on public.app_error_events for insert
to anon, authenticated
with check (
  char_length(trim(message)) between 1 and 2000
  and char_length(coalesce(stack, '')) <= 8000
  and char_length(action) <= 120
  and char_length(screen) <= 120
  and (actor_email = '' or actor_email = (auth.jwt() ->> 'email'))
);

drop policy if exists "Authenticated admins can manage promotion settings" on public.promotion_settings;
drop policy if exists "Owners can manage promotion settings" on public.promotion_settings;
create policy "Owners can manage promotion settings"
on public.promotion_settings for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

drop policy if exists "Owners can manage admin users" on public.admin_users;
create policy "Owners can manage admin users"
on public.admin_users for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

drop policy if exists "Admins can manage cash closures" on public.cash_closures;
drop policy if exists "Owners can manage cash closures" on public.cash_closures;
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

drop policy if exists "Admins can manage inventory purchases" on public.inventory_purchases;
drop policy if exists "Catalog managers can manage inventory purchases" on public.inventory_purchases;
drop policy if exists "Catalog managers can insert inventory purchases" on public.inventory_purchases;
drop policy if exists "Catalog managers can read inventory purchases" on public.inventory_purchases;
create policy "Catalog managers can read inventory purchases"
on public.inventory_purchases for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'accountant']));

create policy "Catalog managers can insert inventory purchases"
on public.inventory_purchases for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller']));

drop policy if exists "Admins can manage customer profiles" on public.customer_profiles;
drop policy if exists "Customer managers can manage customer profiles" on public.customer_profiles;
create policy "Customer managers can manage customer profiles"
on public.customer_profiles for all
to authenticated
using (public.has_admin_role(array['owner', 'seller']))
with check (public.has_admin_role(array['owner', 'seller']));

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
values
  ('001', 'catalog_security', 'bootstrap'),
  ('002', 'timestamps_and_order_status_rules', 'bootstrap'),
  ('003', 'customer_order_coupon_validation', 'bootstrap'),
  ('004', 'admin_operations_foundation', 'bootstrap'),
  ('005', 'admin_realtime', 'bootstrap'),
  ('006', 'harden_admin_roles_and_outbox', 'bootstrap'),
  ('007', 'inventory_consistency_and_diagnostics', 'bootstrap'),
  ('008', 'advanced_admin_security', 'bootstrap'),
  ('009', 'customer_order_client_created_at', 'bootstrap'),
  ('010', 'order_status_history', 'bootstrap'),
  ('011', 'server_audit_events', 'bootstrap'),
  ('012', 'admin_rpc_idempotency', 'bootstrap'),
  ('013', 'cash_snapshot_and_courier_history', 'bootstrap'),
  ('014', 'stock_reservation_and_payment_status', 'bootstrap'),
  ('015', 'payment_proofs_and_history', 'bootstrap'),
  ('016', 'payment_proof_retry_and_operation_dedupe', 'bootstrap'),
  ('017', 'private_payment_proofs', 'bootstrap'),
  ('018', 'admin_audit_and_rls_hardening', 'bootstrap'),
  ('019', 'backup_runs_and_error_observability', 'bootstrap'),
  ('020', 'payment_review_status', 'bootstrap'),
  ('021', 'privacy_retention_cleanup', 'bootstrap'),
  ('022', 'operational_notifications_and_cash_shifts', 'bootstrap'),
  ('023', 'customer_payment_proof_attach_rpc', 'bootstrap'),
  ('024', 'orphan_payment_proof_retention', 'bootstrap'),
  ('025', 'public_rpc_rate_limits_and_schema_migrations', 'bootstrap'),
  ('026', 'edge_payment_proof_upload_and_rate_limit_alerts', 'bootstrap'),
  ('027', 'operational_health_panel_and_external_alerts', 'bootstrap'),
  ('028', 'operational_alert_acknowledgements_and_runbooks', 'bootstrap'),
  ('029', 'operational_health_cron_and_alert_history', 'bootstrap'),
  ('030', 'operational_health_runs_and_deadman', 'bootstrap'),
  ('031', 'marketing_campaign_settings', 'bootstrap'),
  ('032', 'operating_expenses_accounting', 'bootstrap'),
  ('033', 'fine_grained_admin_security', 'bootstrap'),
  ('034', 'multi_store_and_digital_payment_ledger', 'bootstrap'),
  ('035', 'product_archive_metadata', 'bootstrap'),
  ('036', 'approval_requests_product_images_and_returns_workflow', 'bootstrap'),
  ('037', 'order_claims_approval_rpc_and_product_image_hygiene', 'bootstrap'),
  ('038', 'realtime_permissions_ledger_cash_inventory_lots', 'bootstrap'),
  ('039', 'presence_locks_pos_config_snapshots', 'bootstrap'),
  ('040', 'admin_rpc_indexes_immutable_audit_snapshots', 'bootstrap'),
  ('041', 'admin_platform_flags_observability_inbox_warehouse_stores', 'bootstrap'),
  ('042', 'admin_entity_timeline_conflicts_commands_bulk_undo_sla', 'bootstrap'),
  ('043', 'admin_rules_catalog_picking_bank_purchase_customer_profit', 'bootstrap'),
  ('044', 'admin_growth_intelligence_snapshots', 'bootstrap'),
  ('045', 'admin_optimization_snapshots', 'bootstrap'),
  ('046', 'owner_copilot_snapshots', 'bootstrap'),
  ('047', 'admin_reliability_training', 'bootstrap'),
  ('048', 'admin_governance_controls', 'bootstrap'),
  ('049', 'admin_financial_control', 'bootstrap')
on conflict (version) do update
set name = excluded.name;
