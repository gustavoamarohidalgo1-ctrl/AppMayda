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

create index if not exists operational_alert_acknowledgements_updated_at_idx
on public.operational_alert_acknowledgements(updated_at desc);

create index if not exists operational_alert_acknowledgements_status_idx
on public.operational_alert_acknowledgements(status, updated_at desc);

alter table public.operational_alert_acknowledgements enable row level security;

drop trigger if exists operational_alert_acknowledgements_set_updated_at on public.operational_alert_acknowledgements;
create trigger operational_alert_acknowledgements_set_updated_at
before update on public.operational_alert_acknowledgements
for each row
execute function public.set_updated_at();

grant select, insert, update on public.operational_alert_acknowledgements to authenticated;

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

insert into public.schema_migrations (version, name, source)
values ('028', 'operational_alert_acknowledgements_and_runbooks', 'migration')
on conflict (version) do update
set name = excluded.name;
