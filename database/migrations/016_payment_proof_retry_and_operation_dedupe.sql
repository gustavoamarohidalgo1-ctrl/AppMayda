-- Retry-safe payment proof uploads and duplicate operation validation.

create index if not exists orders_payment_operation_number_idx
on public.orders(payment_method, payment_operation_number)
where payment_operation_number is not null;

create or replace function public.validate_order_payment_operation_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.payment_operation_number := nullif(trim(coalesce(new.payment_operation_number, '')), '');

  if new.payment_operation_number is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('payment_operation:' || new.payment_method || ':' || new.payment_operation_number));

  if exists (
    select 1
    from public.orders
    where orders.payment_method = new.payment_method
      and orders.payment_operation_number = new.payment_operation_number
      and orders.id <> new.id
  ) then
    raise exception 'duplicate_payment_operation_number';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_validate_payment_operation_number on public.orders;
create trigger orders_validate_payment_operation_number
before insert or update of payment_method, payment_operation_number on public.orders
for each row
execute function public.validate_order_payment_operation_number();
