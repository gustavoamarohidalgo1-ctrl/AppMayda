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

create index if not exists operational_alert_events_status_idx
on public.operational_alert_events(status, last_seen_at desc);

create index if not exists operational_alert_events_source_key_idx
on public.operational_alert_events(alert_source, alert_key);

create index if not exists operational_alert_events_last_notified_at_idx
on public.operational_alert_events(last_notified_at desc);

alter table public.operational_alert_events enable row level security;

drop trigger if exists operational_alert_events_set_updated_at on public.operational_alert_events;
create trigger operational_alert_events_set_updated_at
before update on public.operational_alert_events
for each row
execute function public.set_updated_at();

grant select, insert, update on public.operational_alert_events to authenticated;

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

insert into public.schema_migrations (version, name, source)
values ('029', 'operational_health_cron_and_alert_history', 'migration')
on conflict (version) do update
set name = excluded.name;
