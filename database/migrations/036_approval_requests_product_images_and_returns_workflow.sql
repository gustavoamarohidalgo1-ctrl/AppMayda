-- Centralize critical approval requests and prepare catalog image uploads in
-- Supabase Storage. Return/refund workflow state is stored inside local claim
-- JSON for now; the shared code emits audit events and payment/stock markers.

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

create index if not exists approval_requests_status_created_idx
on public.approval_requests(status, created_at desc);

create index if not exists approval_requests_action_target_idx
on public.approval_requests(action, target_id);

drop trigger if exists approval_requests_set_updated_at on public.approval_requests;
create trigger approval_requests_set_updated_at
before update on public.approval_requests
for each row
execute function public.set_updated_at();

drop trigger if exists approval_requests_admin_audit on public.approval_requests;
create trigger approval_requests_admin_audit
after insert or update or delete on public.approval_requests
for each row
execute function public.record_admin_table_audit_event();

alter table public.approval_requests enable row level security;
grant select, insert, update on public.approval_requests to authenticated;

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

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Product images are publicly readable" on storage.objects';
    execute 'drop policy if exists "Catalog managers can upload product images" on storage.objects';
    execute 'drop policy if exists "Catalog managers can update product images" on storage.objects';
    execute 'drop policy if exists "Catalog managers can delete product images" on storage.objects';
    execute 'create policy "Product images are publicly readable" on storage.objects for select to anon, authenticated using (bucket_id = ''product-images'')';
    execute 'create policy "Catalog managers can upload product images" on storage.objects for insert to authenticated with check (bucket_id = ''product-images'' and public.has_admin_permission(''product.basic.write''))';
    execute 'create policy "Catalog managers can update product images" on storage.objects for update to authenticated using (bucket_id = ''product-images'' and public.has_admin_permission(''product.basic.write'')) with check (bucket_id = ''product-images'' and public.has_admin_permission(''product.basic.write''))';
    execute 'create policy "Catalog managers can delete product images" on storage.objects for delete to authenticated using (bucket_id = ''product-images'' and public.has_admin_permission(''product.delete''))';
  end if;
end $$;

insert into public.schema_migrations (version, name, source)
values ('036', 'approval_requests_product_images_and_returns_workflow', 'migration')
on conflict (version) do update
set name = excluded.name,
    source = excluded.source;
