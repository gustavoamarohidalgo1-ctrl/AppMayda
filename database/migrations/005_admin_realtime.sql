-- Enable realtime streams for the admin dashboard.

alter table if exists public.orders replica identity full;
alter table if exists public.products replica identity full;

do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    begin
      alter publication supabase_realtime add table public.orders;
    exception
      when duplicate_object then null;
    end;

    begin
      alter publication supabase_realtime add table public.products;
    exception
      when duplicate_object then null;
    end;
  end if;
end $$;
