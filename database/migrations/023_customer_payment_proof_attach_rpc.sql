-- Let customers attach queued payment proofs without bypassing order RLS.

create or replace function public.validate_order_payment_proof_path()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_path text := nullif(trim(coalesce(new.payment_proof_image_url, '')), '');
  safe_order_path text := substr(regexp_replace(new.id, '[^a-zA-Z0-9_-]', '-', 'g'), 1, 80);
begin
  if normalized_path is null then
    new.payment_proof_image_url := null;
    return new;
  end if;

  if normalized_path like '/%'
    or normalized_path like '%://%'
    or position('/' in normalized_path) = 0
    or normalized_path !~ '^[a-zA-Z0-9._~!$&''()*+,;=:@/-]+$' then
    raise exception 'invalid_payment_proof_path';
  end if;

  if split_part(normalized_path, '/', 1) <> safe_order_path then
    raise exception 'payment_proof_order_mismatch';
  end if;

  new.payment_proof_image_url := normalized_path;
  return new;
end;
$$;

drop trigger if exists orders_validate_payment_proof_path on public.orders;
create trigger orders_validate_payment_proof_path
before insert or update of payment_proof_image_url on public.orders
for each row
execute function public.validate_order_payment_proof_path();

drop function if exists public.attach_customer_payment_proof(text, text, text, timestamptz);
create or replace function public.attach_customer_payment_proof(
  order_id_input text,
  phone_input text,
  payment_proof_image_url_input text,
  payment_proof_submitted_at_input timestamptz default now()
)
returns table (
  id text,
  payment_proof_image_url text,
  payment_proof_submitted_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_path text := nullif(trim(coalesce(payment_proof_image_url_input, '')), '');
  safe_order_path text := '';
  target_order public.orders%rowtype;
begin
  perform set_config('appmayda.admin_rpc', 'true', true);

  if normalized_path is null then
    raise exception 'invalid_payment_proof_path';
  end if;

  if normalized_path like '/%'
    or normalized_path like '%://%'
    or position('/' in normalized_path) = 0
    or normalized_path !~ '^[a-zA-Z0-9._~!$&''()*+,;=:@/-]+$' then
    raise exception 'invalid_payment_proof_path';
  end if;

  select *
  into target_order
  from public.orders
  where orders.id = trim(coalesce(order_id_input, ''))
    and regexp_replace(orders.customer_phone, '\D', '', 'g') = regexp_replace(coalesce(phone_input, ''), '\D', '', 'g')
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  if target_order.payment_method = 'Efectivo' then
    raise exception 'payment_proof_not_required';
  end if;

  safe_order_path := substr(regexp_replace(target_order.id, '[^a-zA-Z0-9_-]', '-', 'g'), 1, 80);

  if split_part(normalized_path, '/', 1) <> safe_order_path then
    raise exception 'payment_proof_order_mismatch';
  end if;

  if target_order.payment_proof_image_url is not null
    and target_order.payment_proof_image_url <> normalized_path then
    raise exception 'payment_proof_already_attached';
  end if;

  return query
  update public.orders
  set payment_proof_image_url = normalized_path,
      payment_proof_submitted_at = coalesce(payment_proof_submitted_at_input, target_order.payment_proof_submitted_at, now())
  where orders.id = target_order.id
  returning orders.id, orders.payment_proof_image_url, orders.payment_proof_submitted_at;
end;
$$;

grant execute on function public.attach_customer_payment_proof(text, text, text, timestamptz) to anon, authenticated;
