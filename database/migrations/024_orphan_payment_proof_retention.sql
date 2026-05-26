-- Prune old payment proof objects that were uploaded but never linked to an order.

create or replace function public.run_privacy_retention_cleanup(retention_input jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  app_error_days integer := greatest(coalesce(nullif(retention_input ->> 'app_error_days', '')::integer, 30), 1);
  audit_days integer := greatest(coalesce(nullif(retention_input ->> 'audit_days', '')::integer, 365), 30);
  backup_days integer := greatest(coalesce(nullif(retention_input ->> 'backup_days', '')::integer, 45), 1);
  payment_history_days integer := greatest(coalesce(nullif(retention_input ->> 'payment_history_days', '')::integer, 365), 30);
  payment_proof_days integer := greatest(coalesce(nullif(retention_input ->> 'payment_proof_days', '')::integer, 180), 30);
  app_error_cutoff timestamptz := now() - make_interval(days => app_error_days);
  audit_cutoff timestamptz := now() - make_interval(days => audit_days);
  backup_cutoff timestamptz := now() - make_interval(days => backup_days);
  payment_history_cutoff timestamptz := now() - make_interval(days => payment_history_days);
  payment_proof_cutoff timestamptz := now() - make_interval(days => payment_proof_days);
  app_error_deleted integer := 0;
  audit_deleted integer := 0;
  backup_deleted integer := 0;
  order_payment_history_deleted integer := 0;
  order_proofs_redacted integer := 0;
  redacted_proof_paths text[] := '{}';
  storage_orphan_proofs_deleted integer := 0;
  storage_proofs_deleted integer := 0;
begin
  perform set_config('appmayda.admin_rpc', 'true', true);

  if not public.has_admin_role(array['owner']) then
    raise exception 'insufficient_admin_role';
  end if;

  delete from public.app_error_events
  where created_at < app_error_cutoff;
  get diagnostics app_error_deleted = row_count;

  delete from public.admin_backup_runs
  where coalesce(expires_at, created_at) < backup_cutoff;
  get diagnostics backup_deleted = row_count;

  delete from public.audit_events
  where created_at < audit_cutoff;
  get diagnostics audit_deleted = row_count;

  delete from public.order_payment_history
  where changed_at < payment_history_cutoff;
  get diagnostics order_payment_history_deleted = row_count;

  with target_order_proofs as (
    select id, payment_proof_image_url
    from public.orders
    where payment_proof_image_url is not null
      and coalesce(payment_proof_submitted_at, created_at) < payment_proof_cutoff
      and status in ('delivered', 'cancelled')
      and payment_status in ('verified', 'rejected', 'refunded')
  ),
  redacted_orders as (
    update public.orders orders
    set payment_proof_image_url = null
    from target_order_proofs target
    where orders.id = target.id
    returning target.payment_proof_image_url
  )
  select
    coalesce(array_agg(payment_proof_image_url), array[]::text[]),
    count(*)::integer
  into redacted_proof_paths, order_proofs_redacted
  from redacted_orders;

  if to_regclass('storage.objects') is not null and array_length(redacted_proof_paths, 1) > 0 then
    execute $delete_storage$
      delete from storage.objects
      where bucket_id = 'payment-proofs'
        and name = any($1)
        and created_at < $2
    $delete_storage$
    using redacted_proof_paths, payment_proof_cutoff;
    get diagnostics storage_proofs_deleted = row_count;
  end if;

  if to_regclass('storage.objects') is not null then
    execute $delete_orphan_storage$
      delete from storage.objects storage_object
      where storage_object.bucket_id = 'payment-proofs'
        and storage_object.created_at < $1
        and not exists (
          select 1
          from public.orders
          where orders.payment_proof_image_url = storage_object.name
        )
    $delete_orphan_storage$
    using payment_proof_cutoff;
    get diagnostics storage_orphan_proofs_deleted = row_count;
  end if;

  perform public.record_server_audit_event(
    'privacy_retention_cleanup',
    'report',
    'privacy',
    'Retencion y privacidad ejecutada',
    jsonb_build_object(
      'app_error_deleted', app_error_deleted,
      'audit_deleted', audit_deleted,
      'backup_deleted', backup_deleted,
      'order_payment_history_deleted', order_payment_history_deleted,
      'order_proofs_redacted', order_proofs_redacted,
      'storage_orphan_proofs_deleted', storage_orphan_proofs_deleted,
      'storage_proofs_deleted', storage_proofs_deleted,
      'policy', retention_input
    ),
    'high'
  );

  return jsonb_build_object(
    'app_error_deleted', app_error_deleted,
    'audit_deleted', audit_deleted,
    'backup_deleted', backup_deleted,
    'order_payment_history_deleted', order_payment_history_deleted,
    'order_proofs_redacted', order_proofs_redacted,
    'storage_orphan_proofs_deleted', storage_orphan_proofs_deleted,
    'storage_proofs_deleted', storage_proofs_deleted
  );
end;
$$;

grant execute on function public.run_privacy_retention_cleanup(jsonb) to authenticated;
