-- Keep payment proof uploads private and expose them only through short-lived admin signed URLs.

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
  end if;
end $$;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Customers can upload payment proofs" on storage.objects';
    execute 'create policy "Customers can upload payment proofs" on storage.objects for insert to anon, authenticated with check (bucket_id = ''payment-proofs'')';
    execute 'drop policy if exists "Payment proofs are readable" on storage.objects';
    execute 'drop policy if exists "Payment proofs are readable by admins" on storage.objects';
    execute 'create policy "Payment proofs are readable by admins" on storage.objects for select to authenticated using (bucket_id = ''payment-proofs'' and public.has_admin_role(array[''owner'', ''seller'']))';
  end if;
end $$;
