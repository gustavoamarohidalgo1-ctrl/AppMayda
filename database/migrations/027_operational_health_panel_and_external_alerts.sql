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

create index if not exists external_alert_deliveries_created_at_idx on public.external_alert_deliveries(created_at desc);
create index if not exists external_alert_deliveries_notification_idx on public.external_alert_deliveries(notification_id, created_at desc);

alter table public.external_alert_deliveries enable row level security;

grant select on public.external_alert_deliveries to authenticated;

drop policy if exists "Owners can read external alert deliveries" on public.external_alert_deliveries;
create policy "Owners can read external alert deliveries"
on public.external_alert_deliveries for select
to authenticated
using (public.has_admin_role(array['owner']));

insert into public.schema_migrations (version, name, source)
values ('027', 'operational_health_panel_and_external_alerts', 'migration')
on conflict (version) do update
set name = excluded.name;
