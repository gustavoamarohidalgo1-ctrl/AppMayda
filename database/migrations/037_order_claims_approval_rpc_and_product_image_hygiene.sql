-- Persist claims/return workflows, resolve approval requests atomically and add
-- product image upload hygiene helpers.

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

create index if not exists order_claims_store_created_idx on public.order_claims(store_id, created_at desc);
create index if not exists order_claims_order_id_idx on public.order_claims(order_id);
create index if not exists order_claims_status_idx on public.order_claims(store_id, status);
create index if not exists order_claims_reason_idx on public.order_claims(store_id, reason);

drop trigger if exists order_claims_set_updated_at on public.order_claims;
create trigger order_claims_set_updated_at
before update on public.order_claims
for each row
execute function public.set_updated_at();

drop trigger if exists order_claims_admin_audit on public.order_claims;
create trigger order_claims_admin_audit
after insert or update or delete on public.order_claims
for each row
execute function public.record_admin_table_audit_event();

alter table public.order_claims enable row level security;
grant select, insert, update on public.order_claims to authenticated;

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

grant execute on function public.resolve_approval_request(text, text, text) to authenticated;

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

grant execute on function public.cleanup_orphan_product_images(integer) to authenticated;

insert into public.schema_migrations (version, name, source)
values ('037', 'order_claims_approval_rpc_and_product_image_hygiene', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
