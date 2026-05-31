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

create index if not exists rpc_rate_limit_alerts_status_idx on public.rpc_rate_limit_alerts(status, last_seen_at desc);
create index if not exists rpc_rate_limit_alerts_bucket_idx on public.rpc_rate_limit_alerts(bucket, last_seen_at desc);

alter table public.rpc_rate_limit_alerts enable row level security;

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

revoke all on function public.get_rpc_rate_limit_subject(text) from public;
revoke all on function public.assert_rpc_rate_limit(text, text, integer, integer) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.get_rpc_rate_limit_subject(text) to service_role';
    execute 'grant execute on function public.assert_rpc_rate_limit(text, text, integer, integer) to service_role';
  end if;

  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Customers can upload payment proofs" on storage.objects';
  end if;
end $$;

grant select on public.rpc_rate_limit_alerts to authenticated;
grant update (status) on public.rpc_rate_limit_alerts to authenticated;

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

insert into public.schema_migrations (version, name, source)
values ('026', 'edge_payment_proof_upload_and_rate_limit_alerts', 'migration')
on conflict (version) do update
set name = excluded.name;
