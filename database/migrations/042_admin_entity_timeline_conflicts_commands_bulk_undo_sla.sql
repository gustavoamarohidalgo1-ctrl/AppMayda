-- Admin entity timeline, offline conflict center, command palette,
-- safe bulk actions, undo windows and order SLA measurements.

create table if not exists public.entity_timeline_events (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  title text not null default '',
  detail text not null default '',
  actor_email text not null default '',
  source text not null default 'manual' check (source in ('approval', 'audit', 'critical_audit', 'manual', 'order_courier', 'order_payment', 'order_status')),
  before_data jsonb,
  after_data jsonb,
  approval_request_id text references public.approval_requests(id) on delete set null,
  critical_audit_event_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists entity_timeline_store_created_idx
on public.entity_timeline_events(store_id, created_at desc);

create index if not exists entity_timeline_entity_idx
on public.entity_timeline_events(entity_type, entity_id, created_at desc);

create index if not exists entity_timeline_actor_idx
on public.entity_timeline_events(lower(actor_email), created_at desc);

alter table public.entity_timeline_events enable row level security;
grant select, insert on public.entity_timeline_events to authenticated;

drop policy if exists "Admins can read entity timeline events" on public.entity_timeline_events;
create policy "Admins can read entity timeline events"
on public.entity_timeline_events for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Admins can append entity timeline events" on public.entity_timeline_events;
create policy "Admins can append entity timeline events"
on public.entity_timeline_events for insert
to authenticated
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

create or replace function public.get_entity_timeline(
  entity_type_input text,
  entity_id_input text,
  limit_input integer default 80
)
returns table (
  id text,
  store_id text,
  entity_type text,
  entity_id text,
  action text,
  title text,
  detail text,
  actor_email text,
  before_data jsonb,
  after_data jsonb,
  approval_request_id text,
  critical_audit_event_id text,
  source text,
  metadata jsonb,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with requested as (
    select
      lower(trim(entity_type_input)) as entity_type,
      trim(entity_id_input) as entity_id,
      greatest(1, least(coalesce(limit_input, 80), 200)) as row_limit
  ),
  timeline_rows as (
    select
      event.id,
      event.store_id,
      event.entity_type,
      event.entity_id,
      event.action,
      event.title,
      event.detail,
      event.actor_email,
      event.before_data,
      event.after_data,
      event.approval_request_id,
      event.critical_audit_event_id,
      event.source,
      event.metadata,
      event.created_at
    from public.entity_timeline_events event, requested
    where event.entity_type = requested.entity_type
      and event.entity_id = requested.entity_id

    union all

    select
      'audit-' || audit_events.id::text,
      audit_events.store_id,
      audit_events.entity_type,
      audit_events.entity_id,
      audit_events.action,
      coalesce(nullif(audit_events.detail, ''), audit_events.action),
      audit_events.detail,
      audit_events.actor_email,
      audit_events.metadata -> 'before_data',
      audit_events.metadata -> 'after_data',
      null::text,
      null::text,
      'audit',
      audit_events.metadata,
      audit_events.created_at
    from public.audit_events audit_events, requested
    where audit_events.entity_type = requested.entity_type
      and audit_events.entity_id = requested.entity_id

    union all

    select
      'critical-audit-' || critical_events.id::text,
      critical_events.store_id,
      critical_events.entity_type,
      critical_events.entity_id,
      critical_events.action,
      coalesce(nullif(critical_events.detail, ''), critical_events.action),
      critical_events.detail,
      critical_events.actor_email,
      critical_events.metadata -> 'before_data',
      critical_events.metadata -> 'after_data',
      null::text,
      critical_events.id::text,
      'critical_audit',
      critical_events.metadata,
      critical_events.created_at
    from public.admin_critical_audit_events critical_events, requested
    where critical_events.entity_type = requested.entity_type
      and critical_events.entity_id = requested.entity_id

    union all

    select
      'approval-' || approval_requests.id,
      approval_requests.store_id,
      requested.entity_type,
      approval_requests.target_id,
      approval_requests.action,
      approval_requests.title,
      approval_requests.detail,
      coalesce(nullif(approval_requests.approved_by, ''), nullif(approval_requests.rejected_by, ''), approval_requests.requested_by),
      jsonb_build_object('status', 'pending_owner'),
      jsonb_build_object('status', approval_requests.status),
      approval_requests.id,
      null::text,
      'approval',
      jsonb_build_object(
        'reason', approval_requests.reason,
        'requirement', approval_requests.requirement,
        'evidence', approval_requests.evidence
      ),
      coalesce(approval_requests.approved_at, approval_requests.rejected_at, approval_requests.created_at)
    from public.approval_requests approval_requests, requested
    where approval_requests.target_id = requested.entity_id

    union all

    select
      'order-status-' || order_status_history.id::text,
      order_status_history.store_id,
      'order',
      order_status_history.order_id,
      'order_status_change',
      'Cambio de estado',
      coalesce(order_status_history.previous_status, 'inicio') || ' -> ' || order_status_history.next_status,
      order_status_history.actor_email,
      jsonb_build_object('status', order_status_history.previous_status),
      jsonb_build_object('status', order_status_history.next_status),
      null::text,
      null::text,
      'order_status',
      jsonb_build_object('source', order_status_history.source),
      order_status_history.changed_at
    from public.order_status_history order_status_history, requested
    where requested.entity_type = 'order'
      and order_status_history.order_id = requested.entity_id

    union all

    select
      'order-payment-' || order_payment_history.id::text,
      order_payment_history.store_id,
      'order',
      order_payment_history.order_id,
      'order_payment_status_change',
      'Cambio de pago',
      coalesce(nullif(order_payment_history.note, ''), coalesce(order_payment_history.previous_payment_status, 'inicio') || ' -> ' || order_payment_history.next_payment_status),
      order_payment_history.actor_email,
      jsonb_build_object('payment_status', order_payment_history.previous_payment_status),
      jsonb_build_object('payment_status', order_payment_history.next_payment_status),
      null::text,
      null::text,
      'order_payment',
      jsonb_build_object('source', order_payment_history.source),
      order_payment_history.changed_at
    from public.order_payment_history order_payment_history, requested
    where requested.entity_type = 'order'
      and order_payment_history.order_id = requested.entity_id

    union all

    select
      'order-courier-' || order_courier_history.id::text,
      order_courier_history.store_id,
      'order',
      order_courier_history.order_id,
      'order_courier_assignment',
      'Asignacion de repartidor',
      coalesce(order_courier_history.previous_courier_email, 'sin repartidor') || ' -> ' || coalesce(order_courier_history.next_courier_email, 'sin repartidor'),
      order_courier_history.actor_email,
      jsonb_build_object('courier_email', order_courier_history.previous_courier_email),
      jsonb_build_object('courier_email', order_courier_history.next_courier_email),
      null::text,
      null::text,
      'order_courier',
      jsonb_build_object('source', order_courier_history.source),
      order_courier_history.changed_at
    from public.order_courier_history order_courier_history, requested
    where requested.entity_type = 'order'
      and order_courier_history.order_id = requested.entity_id
  )
  select timeline_rows.*
  from timeline_rows, requested
  order by timeline_rows.created_at desc
  limit (select row_limit from requested);
$$;

grant execute on function public.get_entity_timeline(text, text, integer) to authenticated;

create table if not exists public.offline_conflict_records (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  action_label text not null default 'Conflicto offline',
  entity_type text not null,
  entity_id text not null,
  reason text not null default '',
  local_data jsonb not null default '{}'::jsonb,
  remote_data jsonb not null default '{}'::jsonb,
  merged_data jsonb,
  selected_data jsonb,
  field_diffs jsonb not null default '[]'::jsonb,
  resolution text check (resolution is null or resolution in ('discard', 'manual', 'merge', 'retry', 'use_local', 'use_remote')),
  status text not null default 'pending' check (status in ('discarded', 'manual', 'pending', 'resolved', 'retrying')),
  remote_actor text,
  resolved_by text,
  resolved_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists offline_conflict_store_status_idx
on public.offline_conflict_records(store_id, status, updated_at desc);

create index if not exists offline_conflict_entity_idx
on public.offline_conflict_records(entity_type, entity_id, updated_at desc);

drop trigger if exists offline_conflict_records_set_updated_at on public.offline_conflict_records;
create trigger offline_conflict_records_set_updated_at
before update on public.offline_conflict_records
for each row
execute function public.set_updated_at();

alter table public.offline_conflict_records enable row level security;
grant select, insert, update on public.offline_conflict_records to authenticated;

drop policy if exists "Admins can read offline conflict records" on public.offline_conflict_records;
create policy "Admins can read offline conflict records"
on public.offline_conflict_records for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Admins can manage offline conflict records" on public.offline_conflict_records;
create policy "Admins can manage offline conflict records"
on public.offline_conflict_records for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

create or replace function public.resolve_offline_conflict(conflict_input jsonb)
returns public.offline_conflict_records
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_record public.offline_conflict_records%rowtype;
  resolution_value text := nullif(conflict_input ->> 'resolution', '');
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.offline_conflict_records (
    id,
    store_id,
    action_label,
    entity_type,
    entity_id,
    reason,
    local_data,
    remote_data,
    merged_data,
    selected_data,
    field_diffs,
    resolution,
    status,
    remote_actor,
    resolved_by,
    resolved_at,
    metadata
  )
  values (
    coalesce(nullif(conflict_input ->> 'id', ''), 'conflict-' || gen_random_uuid()::text),
    public.normalize_store_id(conflict_input ->> 'store_id'),
    coalesce(nullif(conflict_input ->> 'action_label', ''), 'Conflicto offline'),
    coalesce(nullif(conflict_input ->> 'entity_type', ''), 'unknown'),
    coalesce(nullif(conflict_input ->> 'entity_id', ''), 'unknown'),
    coalesce(conflict_input ->> 'reason', ''),
    coalesce(conflict_input -> 'local_data', '{}'::jsonb),
    coalesce(conflict_input -> 'remote_data', '{}'::jsonb),
    conflict_input -> 'merged_data',
    conflict_input -> 'selected_data',
    coalesce(conflict_input -> 'field_diffs', '[]'::jsonb),
    resolution_value,
    coalesce(
      nullif(conflict_input ->> 'status', ''),
      case
        when resolution_value = 'retry' then 'retrying'
        when resolution_value = 'discard' then 'discarded'
        when resolution_value = 'manual' then 'manual'
        when resolution_value in ('merge', 'use_local', 'use_remote') then 'resolved'
        else 'pending'
      end
    ),
    nullif(conflict_input ->> 'remote_actor', ''),
    coalesce(nullif(conflict_input ->> 'resolved_by', ''), auth.jwt() ->> 'email'),
    coalesce(nullif(conflict_input ->> 'resolved_at', '')::timestamptz, case when resolution_value is null then null else now() end),
    coalesce(conflict_input -> 'metadata', '{}'::jsonb)
  )
  on conflict (id) do update
  set action_label = excluded.action_label,
      reason = excluded.reason,
      local_data = excluded.local_data,
      remote_data = excluded.remote_data,
      merged_data = excluded.merged_data,
      selected_data = excluded.selected_data,
      field_diffs = excluded.field_diffs,
      resolution = excluded.resolution,
      status = excluded.status,
      remote_actor = excluded.remote_actor,
      resolved_by = excluded.resolved_by,
      resolved_at = excluded.resolved_at,
      metadata = excluded.metadata,
      updated_at = now()
  returning * into saved_record;

  return saved_record;
end;
$$;

grant execute on function public.resolve_offline_conflict(jsonb) to authenticated;

create table if not exists public.admin_command_palette_actions (
  id text primary key,
  action text not null,
  title text not null,
  detail text not null default '',
  target_tab text not null,
  search_terms text not null default '',
  feature_flag_key text,
  required_permission text,
  priority integer not null default 50,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists admin_command_palette_actions_set_updated_at on public.admin_command_palette_actions;
create trigger admin_command_palette_actions_set_updated_at
before update on public.admin_command_palette_actions
for each row
execute function public.set_updated_at();

alter table public.admin_command_palette_actions enable row level security;
grant select, insert, update, delete on public.admin_command_palette_actions to authenticated;

drop policy if exists "Admins can read command palette actions" on public.admin_command_palette_actions;
create policy "Admins can read command palette actions"
on public.admin_command_palette_actions for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant']));

drop policy if exists "Owners can manage command palette actions" on public.admin_command_palette_actions;
create policy "Owners can manage command palette actions"
on public.admin_command_palette_actions for all
to authenticated
using (public.has_admin_role(array['owner']))
with check (public.has_admin_role(array['owner']));

insert into public.admin_command_palette_actions (id, action, title, detail, target_tab, search_terms, feature_flag_key, priority)
values
  ('cmd-create-product', 'create_product', 'Crear producto', 'Abrir formulario de producto.', 'products', 'crear producto nuevo catalogo stock', null, 90),
  ('cmd-close-cash', 'close_cash', 'Cerrar caja', 'Abrir cierre de caja del dia.', 'finance', 'cerrar caja cierre cuadre efectivo', 'cash_close_v2', 88),
  ('cmd-generate-snapshot', 'generate_snapshot', 'Generar snapshot', 'Generar snapshot de reportes.', 'reports', 'generar snapshot reporte resumen historico', 'snapshots', 86),
  ('cmd-search-payment-proof', 'search_payment_proof', 'Buscar comprobante', 'Buscar operacion o comprobante.', 'orders', 'buscar comprobante operacion pago yape plin', null, 82),
  ('cmd-open-conflicts', 'open_conflict_center', 'Centro de conflictos offline', 'Resolver local vs remoto.', 'dashboard', 'conflictos offline local remoto resolver sync', 'strict_remote_sync', 80),
  ('cmd-sync-pending', 'sync_pending', 'Sincronizar pendientes', 'Reintentar acciones pendientes.', 'dashboard', 'sincronizar pendientes reintentar outbox offline', 'strict_remote_sync', 78),
  ('cmd-open-approvals', 'open_pending_approvals', 'Aprobaciones pendientes', 'Abrir aprobaciones sensibles.', 'team', 'aprobaciones pendientes dueno riesgo', 'new_permissions', 76),
  ('cmd-export-orders', 'export_orders', 'Exportar pedidos', 'Exportar pedidos filtrados.', 'orders', 'exportar pedidos excel csv descargar', 'exports', 72)
on conflict (id) do nothing;

create or replace function public.get_admin_command_palette(
  query_input text,
  store_id_input text default null,
  limit_input integer default 12
)
returns table (
  id text,
  title text,
  detail text,
  action text,
  kind text,
  priority integer,
  search_term text,
  target_tab text,
  entity_id text,
  disabled boolean,
  reason text
)
language sql
stable
security definer
set search_path = public
as $$
  with requested as (
    select
      lower(trim(coalesce(query_input, ''))) as query,
      public.normalize_store_id(store_id_input) as store_id,
      greatest(1, least(coalesce(limit_input, 12), 40)) as row_limit
  ),
  command_rows as (
    select
      action.id,
      action.title,
      action.detail,
      action.action,
      'command'::text as kind,
      action.priority,
      action.search_terms as search_term,
      action.target_tab,
      null::text as entity_id,
      false as disabled,
      null::text as reason
    from public.admin_command_palette_actions action, requested
    where action.enabled
      and public.has_admin_role(array['owner', 'seller', 'cashier', 'courier', 'accountant'])
      and (
        requested.query = ''
        or lower(action.title || ' ' || action.detail || ' ' || action.search_terms) like '%' || requested.query || '%'
      )

    union all

    select
      'order-' || orders.id,
      orders.id || ' - ' || orders.customer_name,
      orders.customer_phone || ' - ' || orders.payment_method || ' - ' || orders.status,
      'open_entity',
      'entity',
      50,
      orders.id,
      'orders',
      orders.id,
      false,
      null::text
    from public.orders orders, requested
    where orders.store_id = requested.store_id
      and (
        lower(orders.id || ' ' || orders.customer_name || ' ' || orders.customer_phone || ' ' || coalesce(orders.payment_operation_number, '')) like '%' || requested.query || '%'
      )

    union all

    select
      'product-' || products.id,
      products.name,
      'stock ' || products.stock::text || ' - S/ ' || products.price::text,
      'open_entity',
      'entity',
      48,
      products.name,
      'products',
      products.id,
      false,
      null::text
    from public.products products, requested
    where products.store_id = requested.store_id
      and (
        lower(products.id || ' ' || products.name || ' ' || coalesce(products.category_id, '') || ' ' || coalesce(products.barcode, '')) like '%' || requested.query || '%'
      )
  )
  select command_rows.*
  from command_rows, requested
  order by command_rows.priority desc, command_rows.title asc
  limit (select row_limit from requested);
$$;

grant execute on function public.get_admin_command_palette(text, text, integer) to authenticated;

create table if not exists public.admin_bulk_action_runs (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  action_type text not null check (action_type in ('adjust_stock', 'archive_products', 'change_product_category', 'export_orders', 'reassign_courier')),
  entity_type text not null check (entity_type in ('order', 'product')),
  entity_ids jsonb not null default '[]'::jsonb,
  entity_count integer not null default 0 check (entity_count >= 0),
  actor_email text not null default '',
  status text not null default 'pending' check (status in ('applied', 'cancelled', 'pending', 'rolled_back')),
  risk text not null default 'medium' check (risk in ('high', 'low', 'medium')),
  confirmation_required boolean not null default false,
  confirmation_phrase text,
  undo_expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_bulk_action_store_status_idx
on public.admin_bulk_action_runs(store_id, status, created_at desc);

drop trigger if exists admin_bulk_action_runs_set_updated_at on public.admin_bulk_action_runs;
create trigger admin_bulk_action_runs_set_updated_at
before update on public.admin_bulk_action_runs
for each row
execute function public.set_updated_at();

alter table public.admin_bulk_action_runs enable row level security;
grant select, insert, update on public.admin_bulk_action_runs to authenticated;

drop policy if exists "Admins can read bulk action runs" on public.admin_bulk_action_runs;
create policy "Admins can read bulk action runs"
on public.admin_bulk_action_runs for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Admins can manage bulk action runs" on public.admin_bulk_action_runs;
create policy "Admins can manage bulk action runs"
on public.admin_bulk_action_runs for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

create or replace function public.register_admin_bulk_action(action_input jsonb)
returns public.admin_bulk_action_runs
language plpgsql
security definer
set search_path = public
as $$
declare
  entity_ids_value jsonb := coalesce(action_input -> 'entity_ids', '[]'::jsonb);
  action_type_value text := coalesce(nullif(action_input ->> 'action_type', ''), 'export_orders');
  entity_count_value integer := jsonb_array_length(entity_ids_value);
  risk_value text := case
    when action_type_value in ('adjust_stock', 'archive_products') then 'high'
    when action_type_value in ('change_product_category', 'reassign_courier') then 'medium'
    else 'low'
  end;
  saved_run public.admin_bulk_action_runs%rowtype;
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.admin_bulk_action_runs (
    id,
    store_id,
    action_type,
    entity_type,
    entity_ids,
    entity_count,
    actor_email,
    status,
    risk,
    confirmation_required,
    confirmation_phrase,
    undo_expires_at,
    metadata
  )
  values (
    coalesce(nullif(action_input ->> 'id', ''), 'bulk-' || action_type_value || '-' || gen_random_uuid()::text),
    public.normalize_store_id(action_input ->> 'store_id'),
    action_type_value,
    coalesce(nullif(action_input ->> 'entity_type', ''), 'order'),
    entity_ids_value,
    entity_count_value,
    coalesce(nullif(action_input ->> 'actor_email', ''), auth.jwt() ->> 'email', ''),
    coalesce(nullif(action_input ->> 'status', ''), 'pending'),
    risk_value,
    risk_value = 'high' or entity_count_value >= 10,
    nullif(action_input ->> 'confirmation_phrase', ''),
    coalesce(nullif(action_input ->> 'undo_expires_at', '')::timestamptz, now() + interval '5 minutes'),
    coalesce(action_input -> 'metadata', '{}'::jsonb)
  )
  returning * into saved_run;

  return saved_run;
end;
$$;

grant execute on function public.register_admin_bulk_action(jsonb) to authenticated;

create table if not exists public.admin_undo_actions (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  action_type text not null,
  entity_type text not null,
  entity_id text not null,
  actor_email text not null default '',
  status text not null default 'available' check (status in ('applied', 'available', 'cancelled', 'expired')),
  payload jsonb not null default '{}'::jsonb,
  rollback_payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_undo_actions_available_idx
on public.admin_undo_actions(store_id, status, expires_at)
where status = 'available';

create index if not exists admin_undo_actions_entity_idx
on public.admin_undo_actions(entity_type, entity_id, created_at desc);

drop trigger if exists admin_undo_actions_set_updated_at on public.admin_undo_actions;
create trigger admin_undo_actions_set_updated_at
before update on public.admin_undo_actions
for each row
execute function public.set_updated_at();

alter table public.admin_undo_actions enable row level security;
grant select, insert, update on public.admin_undo_actions to authenticated;

drop policy if exists "Admins can read undo actions" on public.admin_undo_actions;
create policy "Admins can read undo actions"
on public.admin_undo_actions for select
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

drop policy if exists "Admins can manage undo actions" on public.admin_undo_actions;
create policy "Admins can manage undo actions"
on public.admin_undo_actions for all
to authenticated
using (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']))
with check (public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']));

create or replace function public.register_admin_undo_action(undo_input jsonb)
returns public.admin_undo_actions
language plpgsql
security definer
set search_path = public
as $$
declare
  saved_action public.admin_undo_actions%rowtype;
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  insert into public.admin_undo_actions (
    id,
    store_id,
    action_type,
    entity_type,
    entity_id,
    actor_email,
    payload,
    rollback_payload,
    expires_at
  )
  values (
    coalesce(nullif(undo_input ->> 'id', ''), 'undo-' || gen_random_uuid()::text),
    public.normalize_store_id(undo_input ->> 'store_id'),
    coalesce(nullif(undo_input ->> 'actionType', ''), nullif(undo_input ->> 'action_type', ''), 'admin_action'),
    coalesce(nullif(undo_input ->> 'entityType', ''), nullif(undo_input ->> 'entity_type', ''), 'unknown'),
    coalesce(nullif(undo_input ->> 'entityId', ''), nullif(undo_input ->> 'entity_id', ''), 'unknown'),
    coalesce(nullif(undo_input ->> 'actorEmail', ''), nullif(undo_input ->> 'actor_email', ''), auth.jwt() ->> 'email', ''),
    coalesce(undo_input -> 'payload', '{}'::jsonb),
    coalesce(undo_input -> 'rollbackPayload', undo_input -> 'rollback_payload', '{}'::jsonb),
    coalesce(nullif(undo_input ->> 'expiresAt', '')::timestamptz, nullif(undo_input ->> 'expires_at', '')::timestamptz, now() + interval '5 minutes')
  )
  on conflict (id) do update
  set payload = excluded.payload,
      rollback_payload = excluded.rollback_payload,
      expires_at = excluded.expires_at,
      updated_at = now()
  returning * into saved_action;

  return saved_action;
end;
$$;

grant execute on function public.register_admin_undo_action(jsonb) to authenticated;

create or replace function public.apply_admin_undo_action(action_id_input text)
returns public.admin_undo_actions
language plpgsql
security definer
set search_path = public
as $$
declare
  target_action public.admin_undo_actions%rowtype;
begin
  if not public.has_admin_role(array['owner', 'seller', 'cashier', 'accountant']) then
    raise exception 'insufficient_admin_role';
  end if;

  select *
  into target_action
  from public.admin_undo_actions
  where id = action_id_input
  for update;

  if not found then
    raise exception 'undo_action_not_found';
  end if;

  if target_action.status <> 'available' then
    return target_action;
  end if;

  if target_action.expires_at <= now() then
    update public.admin_undo_actions
    set status = 'expired',
        updated_at = now()
    where id = action_id_input
    returning * into target_action;

    return target_action;
  end if;

  update public.admin_undo_actions
  set status = 'applied',
      applied_at = now(),
      updated_at = now()
  where id = action_id_input
  returning * into target_action;

  return target_action;
end;
$$;

grant execute on function public.apply_admin_undo_action(text) to authenticated;

create table if not exists public.order_sla_events (
  id text primary key,
  store_id text not null default 'main' references public.stores(id) on update cascade,
  order_id text not null references public.orders(id) on delete cascade,
  stage text not null check (stage in ('confirmed_to_ready', 'payment_pending_to_verified', 'pending_to_confirmed', 'ready_to_delivered')),
  started_at timestamptz not null,
  completed_at timestamptz,
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  target_minutes integer not null check (target_minutes > 0),
  status text not null check (status in ('at_risk', 'breached', 'met', 'open')),
  breached boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists order_sla_events_store_status_idx
on public.order_sla_events(store_id, status, stage, updated_at desc);

create index if not exists order_sla_events_order_idx
on public.order_sla_events(order_id, stage);

drop trigger if exists order_sla_events_set_updated_at on public.order_sla_events;
create trigger order_sla_events_set_updated_at
before update on public.order_sla_events
for each row
execute function public.set_updated_at();

alter table public.order_sla_events enable row level security;
grant select, insert, update on public.order_sla_events to authenticated;

drop policy if exists "Admins can read order SLA events" on public.order_sla_events;
create policy "Admins can read order SLA events"
on public.order_sla_events for select
to authenticated
using (public.has_admin_permission('orders.read') or public.has_admin_permission('reports.view'));

drop policy if exists "Admins can manage order SLA events" on public.order_sla_events;
create policy "Admins can manage order SLA events"
on public.order_sla_events for all
to authenticated
using (public.has_admin_permission('orders.read') or public.has_admin_permission('reports.view'))
with check (public.has_admin_permission('orders.read') or public.has_admin_permission('reports.view'));

create or replace function public.refresh_order_sla_events(store_id_input text default null)
returns setof public.order_sla_events
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_store_id text := public.normalize_store_id(store_id_input);
begin
  if not (public.has_admin_permission('orders.read') or public.has_admin_permission('reports.view')) then
    raise exception 'insufficient_admin_permission';
  end if;

  with order_times as (
    select
      orders.id as order_id,
      orders.store_id,
      coalesce(orders.client_created_at, orders.created_at) as created_at,
      orders.payment_status,
      orders.payment_proof_submitted_at,
      min(status_history.changed_at) filter (where status_history.next_status = 'confirmed') as confirmed_at,
      min(status_history.changed_at) filter (where status_history.next_status = 'ready') as ready_at,
      min(status_history.changed_at) filter (where status_history.next_status = 'delivered') as delivered_at,
      min(payment_history.changed_at) filter (where payment_history.next_payment_status = 'verified') as payment_verified_at
    from public.orders orders
    left join public.order_status_history status_history on status_history.order_id = orders.id
    left join public.order_payment_history payment_history on payment_history.order_id = orders.id
    where orders.store_id = normalized_store_id
      and orders.status <> 'cancelled'
    group by orders.id
  ),
  stages as (
    select
      'sla-' || store_id || '-' || order_id || '-pending_to_confirmed' as id,
      store_id,
      order_id,
      'pending_to_confirmed' as stage,
      created_at as started_at,
      confirmed_at as completed_at,
      15 as target_minutes
    from order_times

    union all

    select
      'sla-' || store_id || '-' || order_id || '-confirmed_to_ready',
      store_id,
      order_id,
      'confirmed_to_ready',
      coalesce(confirmed_at, created_at),
      ready_at,
      60
    from order_times
    where confirmed_at is not null or ready_at is not null or delivered_at is not null

    union all

    select
      'sla-' || store_id || '-' || order_id || '-ready_to_delivered',
      store_id,
      order_id,
      'ready_to_delivered',
      coalesce(ready_at, confirmed_at, created_at),
      delivered_at,
      90
    from order_times
    where ready_at is not null or delivered_at is not null

    union all

    select
      'sla-' || store_id || '-' || order_id || '-payment_pending_to_verified',
      store_id,
      order_id,
      'payment_pending_to_verified',
      coalesce(payment_proof_submitted_at, created_at),
      payment_verified_at,
      45
    from order_times
    where payment_status in ('pending', 'review_required', 'verified') or payment_proof_submitted_at is not null
  ),
  calculated as (
    select
      stages.*,
      greatest(0, floor(extract(epoch from (coalesce(completed_at, now()) - started_at)) / 60))::integer as duration_minutes
    from stages
  )
  insert into public.order_sla_events (
    id,
    store_id,
    order_id,
    stage,
    started_at,
    completed_at,
    duration_minutes,
    target_minutes,
    status,
    breached,
    metadata
  )
  select
    id,
    store_id,
    order_id,
    stage,
    started_at,
    completed_at,
    duration_minutes,
    target_minutes,
    case
      when duration_minutes >= target_minutes then 'breached'
      when completed_at is not null then 'met'
      when duration_minutes >= target_minutes * 0.75 then 'at_risk'
      else 'open'
    end,
    duration_minutes >= target_minutes,
    jsonb_build_object('source', 'refresh_order_sla_events')
  from calculated
  on conflict (id) do update
  set started_at = excluded.started_at,
      completed_at = excluded.completed_at,
      duration_minutes = excluded.duration_minutes,
      target_minutes = excluded.target_minutes,
      status = excluded.status,
      breached = excluded.breached,
      metadata = excluded.metadata,
      updated_at = now();

  return query
  select *
  from public.order_sla_events
  where store_id = normalized_store_id
  order by
    case status when 'breached' then 0 when 'at_risk' then 1 when 'open' then 2 else 3 end,
    duration_minutes desc;
end;
$$;

grant execute on function public.refresh_order_sla_events(text) to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'admin_bulk_action_runs',
      'admin_command_palette_actions',
      'admin_undo_actions',
      'entity_timeline_events',
      'offline_conflict_records',
      'order_sla_events'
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
values ('042', 'admin_entity_timeline_conflicts_commands_bulk_undo_sla', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
