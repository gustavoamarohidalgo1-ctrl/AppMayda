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

create index if not exists operational_health_runs_started_at_idx
on public.operational_health_runs(started_at desc);

create index if not exists operational_health_runs_status_idx
on public.operational_health_runs(status, started_at desc);

create index if not exists operational_health_runs_finished_at_idx
on public.operational_health_runs(finished_at desc);

alter table public.operational_health_runs enable row level security;

drop trigger if exists operational_health_runs_set_updated_at on public.operational_health_runs;
create trigger operational_health_runs_set_updated_at
before update on public.operational_health_runs
for each row
execute function public.set_updated_at();

grant select on public.operational_health_runs to authenticated;

drop policy if exists "Admins can read operational health runs" on public.operational_health_runs;
create policy "Admins can read operational health runs"
on public.operational_health_runs for select
to authenticated
using (public.has_admin_role(array['owner', 'seller']));

insert into public.schema_migrations (version, name, source)
values ('030', 'operational_health_runs_and_deadman', 'migration')
on conflict (version) do update
set name = excluded.name;
