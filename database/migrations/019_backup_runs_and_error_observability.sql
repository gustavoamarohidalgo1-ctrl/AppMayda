-- Real backup runs and app error observability.
-- Owner-only backup snapshots support operational recovery, while customer/admin
-- error events give support a post-release trail without exposing writes broadly.

create table if not exists public.admin_backup_runs (
  id uuid primary key default gen_random_uuid(),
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

create index if not exists admin_backup_runs_created_at_idx on public.admin_backup_runs(created_at desc);
create index if not exists admin_backup_runs_expires_at_idx on public.admin_backup_runs(expires_at);
create index if not exists admin_backup_runs_reason_idx on public.admin_backup_runs(reason);

create index if not exists app_error_events_created_at_idx on public.app_error_events(created_at desc);
create index if not exists app_error_events_surface_idx on public.app_error_events(app_surface, created_at desc);
create index if not exists app_error_events_action_idx on public.app_error_events(action, created_at desc);
create index if not exists app_error_events_severity_idx on public.app_error_events(severity, created_at desc);

alter table public.admin_backup_runs enable row level security;
alter table public.app_error_events enable row level security;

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
