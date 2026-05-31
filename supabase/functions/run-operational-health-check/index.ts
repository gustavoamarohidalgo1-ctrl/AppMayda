import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type AlertChannel = 'email' | 'slack' | 'webhook' | 'whatsapp';
type AlertStatus = 'ignored' | 'open' | 'resolved' | 'reviewed';
type HealthSeverity = 'high' | 'low' | 'medium';

type HealthIssue = {
  actionLabel: string;
  alertId: string;
  alertKey: string;
  detail: string;
  meta: string;
  metadata: Record<string, unknown>;
  severity: HealthSeverity;
  title: string;
};

type StoredAlertEvent = {
  alert_key: string;
  first_seen_at: string;
  id: string;
  last_notified_at?: string | null;
  occurrence_count: number;
  status: AlertStatus;
};

type StoredAcknowledgement = {
  actor_email: string;
  alert_key: string;
  note: string;
  status: Exclude<AlertStatus, 'open'>;
  updated_at: string;
};

type StoredHealthRun = {
  finished_at?: string | null;
  id: string;
  source: string;
  started_at: string;
  status: 'failed' | 'ok' | 'running' | 'warning';
};

type DeliveryResult = {
  channel: AlertChannel;
  errorMessage?: string;
  notificationId: string;
  responseStatus?: number;
  status: 'failed' | 'sent' | 'skipped';
};

const EXPECTED_SCHEMA_MIGRATION_VERSION = '049';
const DEFAULT_ALERT_CHANNELS: AlertChannel[] = ['webhook', 'slack', 'email', 'whatsapp'];

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-appmayda-health-secret',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Origin': '*',
};

const channelEnv: Record<AlertChannel, string> = {
  email: 'APPMAYDA_ALERT_EMAIL_WEBHOOK_URL',
  slack: 'APPMAYDA_ALERT_SLACK_WEBHOOK_URL',
  webhook: 'APPMAYDA_ALERT_WEBHOOK_URL',
  whatsapp: 'APPMAYDA_ALERT_WHATSAPP_WEBHOOK_URL',
};

const jsonResponse = (status: number, payload: Record<string, unknown>) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });

const getIsoHoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

const parseChannels = (value?: string | null): AlertChannel[] => {
  const requested = (value ?? '')
    .split(',')
    .map((channel) => channel.trim().toLowerCase())
    .filter((channel): channel is AlertChannel =>
      channel === 'email' || channel === 'slack' || channel === 'webhook' || channel === 'whatsapp',
    );

  return requested.length > 0 ? requested : DEFAULT_ALERT_CHANNELS;
};

const compareMigrationVersions = (current: string | undefined, expected: string) =>
  Number(current ?? 0) - Number(expected);

const createHealthAlertKey = (id: string, severity: HealthSeverity, meta: string) => {
  const tone = severity === 'high' ? 'red' : severity === 'medium' ? 'yellow' : 'green';

  return `${id}:${tone}:${meta}`;
};

const createChannelBody = (
  channel: AlertChannel,
  notification: { detail: string; id: string; severity: HealthSeverity; title: string },
) => {
  const text = [
    `[AppMayda] ${notification.title}`,
    notification.detail,
    `Severidad: ${notification.severity}.`,
    'Accion: revisar panel de salud.',
  ].join('\n');

  if (channel === 'slack') {
    return {
      text,
      username: 'AppMayda',
    };
  }

  if (channel === 'email') {
    return {
      body: text,
      subject: `[AppMayda] ${notification.title}`,
      to: Deno.env.get('APPMAYDA_ALERT_EMAIL_TO') ?? '',
    };
  }

  if (channel === 'whatsapp') {
    return {
      phone: Deno.env.get('APPMAYDA_ALERT_WHATSAPP_TO') ?? '',
      text,
    };
  }

  return {
    notification,
    source: 'run-operational-health-check',
    text,
  };
};

const dispatchChannel = async (
  channel: AlertChannel,
  notification: { detail: string; id: string; severity: HealthSeverity; title: string },
): Promise<DeliveryResult> => {
  const url = Deno.env.get(channelEnv[channel])?.trim();

  if (!url) {
    return {
      channel,
      errorMessage: `${channelEnv[channel]} not configured`,
      notificationId: notification.id,
      status: 'skipped',
    };
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(createChannelBody(channel, notification)),
    });

    return {
      channel,
      errorMessage: response.ok ? undefined : await response.text(),
      notificationId: notification.id,
      responseStatus: response.status,
      status: response.ok ? 'sent' : 'failed',
    };
  } catch (error) {
    return {
      channel,
      errorMessage: error instanceof Error ? error.message : String(error),
      notificationId: notification.id,
      status: 'failed',
    };
  }
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'GET' && request.method !== 'POST') {
    return jsonResponse(405, { error: 'method_not_allowed' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const healthSecret = Deno.env.get('APPMAYDA_HEALTH_CHECK_SECRET') ?? '';
  const bearerToken = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const headerSecret = request.headers.get('x-appmayda-health-secret') ?? '';

  if (!supabaseUrl || !serviceRoleKey || !healthSecret) {
    return jsonResponse(500, { error: 'health_check_not_configured' });
  }

  if (bearerToken !== healthSecret && headerSecret !== healthSecret) {
    return jsonResponse(401, { error: 'invalid_health_secret' });
  }

  let body: { channels?: AlertChannel[]; source?: string } = {};

  if (request.method === 'POST') {
    try {
      body = await request.json();
    } catch {
      body = {};
    }
  }

  const checkedAt = new Date().toISOString();
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
    },
  });
  const recentSince = getIsoHoursAgo(24);
  const backupStaleBefore = getIsoHoursAgo(48);
  const channels = body.channels?.length
    ? body.channels.filter((channel) => DEFAULT_ALERT_CHANNELS.includes(channel))
    : parseChannels(Deno.env.get('APPMAYDA_HEALTH_ALERT_CHANNELS'));
  const cooldownMinutesInput = Number(Deno.env.get('APPMAYDA_HEALTH_ALERT_COOLDOWN_MINUTES') ?? 60);
  const cooldownMinutes = Number.isFinite(cooldownMinutesInput)
    ? Math.max(5, cooldownMinutesInput)
    : 60;
  const cooldownMs = cooldownMinutes * 60 * 1000;
  const deadmanThresholdInput = Number(Deno.env.get('APPMAYDA_HEALTH_DEADMAN_MINUTES') ?? 30);
  const deadmanThresholdMinutes = Number.isFinite(deadmanThresholdInput)
    ? Math.max(10, deadmanThresholdInput)
    : 30;
  const deadmanThresholdMs = deadmanThresholdMinutes * 60 * 1000;
  const runSource = body.source ?? 'health-cron';
  const checkedAtTimestamp = Date.parse(checkedAt);
  const { data: previousHealthRuns } = await adminClient
    .from('operational_health_runs')
    .select('id,source,status,started_at,finished_at')
    .not('finished_at', 'is', null)
    .order('finished_at', { ascending: false })
    .limit(1);
  const previousHealthRun = ((previousHealthRuns ?? []) as StoredHealthRun[])[0];
  const previousFinishedTimestamp = Date.parse(previousHealthRun?.finished_at ?? '');
  const { data: healthRunRow } = await adminClient
    .from('operational_health_runs')
    .insert({
      channels,
      metadata: {
        deadmanThresholdMinutes,
        previousRunFinishedAt: previousHealthRun?.finished_at ?? null,
        previousRunId: previousHealthRun?.id ?? null,
      },
      source: runSource,
      started_at: checkedAt,
      status: 'running',
    })
    .select('id')
    .maybeSingle();
  const healthRunId = typeof healthRunRow?.id === 'string' ? healthRunRow.id : undefined;

  const [
    rateLimitResult,
    errorsResult,
    ordersResult,
    backupResult,
    migrationsResult,
    deliveriesResult,
    productsResult,
  ] = await Promise.all([
    adminClient
      .from('rpc_rate_limit_alerts')
      .select('id,bucket,observed_count,max_requests,status,last_seen_at')
      .eq('status', 'open')
      .order('last_seen_at', { ascending: false })
      .limit(30),
    adminClient
      .from('app_error_events')
      .select('id,action,message,severity,created_at')
      .neq('severity', 'warning')
      .gte('created_at', recentSince)
      .order('created_at', { ascending: false })
      .limit(100),
    adminClient
      .from('orders')
      .select('id,status,payment_status,payment_method,payment_proof_image_url,payment_operation_number,payment_proof_submitted_at')
      .neq('status', 'cancelled')
      .neq('payment_method', 'Efectivo')
      .limit(500),
    adminClient
      .from('admin_backup_runs')
      .select('id,created_at,status')
      .order('created_at', { ascending: false })
      .limit(1),
    adminClient
      .from('schema_migrations')
      .select('version,name,applied_at')
      .order('version', { ascending: false })
      .limit(1),
    adminClient
      .from('external_alert_deliveries')
      .select('id,channel,status,created_at,error_message')
      .eq('status', 'failed')
      .gte('created_at', recentSince)
      .order('created_at', { ascending: false })
      .limit(50),
    adminClient
      .from('products')
      .select('id,name,stock,min_stock,active')
      .eq('active', true)
      .limit(500),
  ]);

  const rateLimitAlerts = rateLimitResult.data ?? [];
  const recentErrors = errorsResult.data ?? [];
  const pendingProofOrders = (ordersResult.data ?? []).filter((order) =>
    ['pending', 'review_required'].includes(String(order.payment_status)) &&
    Boolean(order.payment_proof_image_url || order.payment_operation_number || order.payment_proof_submitted_at),
  );
  const latestBackup = backupResult.data?.[0];
  const latestMigration = migrationsResult.data?.[0];
  const failedDeliveries = deliveriesResult.data ?? [];
  const criticalProducts = (productsResult.data ?? []).filter((product) =>
    Number(product.stock ?? 0) <= Math.max(0, Number(product.min_stock ?? 0)),
  );
  const queryErrors = [
    rateLimitResult.error && `rate limits: ${rateLimitResult.error.message}`,
    errorsResult.error && `errors: ${errorsResult.error.message}`,
    ordersResult.error && `orders: ${ordersResult.error.message}`,
    backupResult.error && `backups: ${backupResult.error.message}`,
    migrationsResult.error && `migrations: ${migrationsResult.error.message}`,
    deliveriesResult.error && `deliveries: ${deliveriesResult.error.message}`,
    productsResult.error && `products: ${productsResult.error.message}`,
  ].filter(Boolean);
  const issues: HealthIssue[] = [];

  if (
    previousHealthRun &&
    !Number.isNaN(previousFinishedTimestamp) &&
    checkedAtTimestamp - previousFinishedTimestamp > deadmanThresholdMs
  ) {
    const gapMinutes = Math.floor((checkedAtTimestamp - previousFinishedTimestamp) / 60000);
    const meta = `${deadmanThresholdMinutes}m`;
    issues.push({
      actionLabel: 'Revisar scheduler',
      alertId: 'health-cron-deadman',
      alertKey: createHealthAlertKey('health-cron-deadman', 'high', meta),
      detail: `El ultimo chequeo de salud termino hace ${gapMinutes} min; umbral ${deadmanThresholdMinutes} min.`,
      meta,
      metadata: {
        gapMinutes,
        previousRunFinishedAt: previousHealthRun.finished_at,
        previousRunId: previousHealthRun.id,
        thresholdMinutes: deadmanThresholdMinutes,
      },
      severity: 'high',
      title: 'Cron de salud detenido',
    });
  }

  if (queryErrors.length > 0) {
    const meta = String(queryErrors.length);
    issues.push({
      actionLabel: 'Revisar permisos',
      alertId: 'health-cron-query',
      alertKey: createHealthAlertKey('health-cron-query', 'high', meta),
      detail: queryErrors.slice(0, 3).join(' | '),
      meta,
      metadata: { queryErrors },
      severity: 'high',
      title: 'Cron de salud con lecturas fallidas',
    });
  }

  if (rateLimitAlerts.length > 0) {
    const meta = String(rateLimitAlerts.length);
    issues.push({
      actionLabel: 'Revisar abuso',
      alertId: 'health-rate-limit',
      alertKey: createHealthAlertKey('health-rate-limit', 'high', meta),
      detail: `${rateLimitAlerts[0]?.bucket ?? 'rpc'} alcanzo limite de uso.`,
      meta,
      metadata: { count: rateLimitAlerts.length },
      severity: 'high',
      title: 'Abuso RPC',
    });
  }

  if (recentErrors.length > 0) {
    const severity = recentErrors.length > 5 ? 'high' : 'medium';
    const meta = String(recentErrors.length);
    issues.push({
      actionLabel: 'Ver reportes',
      alertId: 'health-errors',
      alertKey: createHealthAlertKey('health-errors', severity, meta),
      detail: `${recentErrors.length} error(es) no-warning en las ultimas 24 h.`,
      meta,
      metadata: { count: recentErrors.length },
      severity,
      title: 'Errores recientes',
    });
  }

  if (pendingProofOrders.length > 0) {
    const meta = String(pendingProofOrders.length);
    issues.push({
      actionLabel: 'Conciliar',
      alertId: 'health-payment-proofs',
      alertKey: createHealthAlertKey('health-payment-proofs', 'medium', meta),
      detail: 'Hay pagos digitales con evidencia pendiente de verificacion.',
      meta,
      metadata: { count: pendingProofOrders.length },
      severity: 'medium',
      title: 'Comprobantes pendientes',
    });
  }

  if (!latestBackup || String(latestBackup.created_at) < backupStaleBefore) {
    const meta = latestBackup ? '48h+' : '0';
    issues.push({
      actionLabel: 'Crear backup',
      alertId: 'health-backups',
      alertKey: createHealthAlertKey('health-backups', 'medium', meta),
      detail: latestBackup ? 'El ultimo backup supera la ventana operativa.' : 'No hay backup registrado.',
      meta,
      metadata: { latestBackupAt: latestBackup?.created_at ?? null },
      severity: 'medium',
      title: 'Backups',
    });
  }

  if (compareMigrationVersions(String(latestMigration?.version ?? ''), EXPECTED_SCHEMA_MIGRATION_VERSION) < 0) {
    const meta = String(latestMigration?.version ?? 'N/D');
    issues.push({
      actionLabel: 'Aplicar migracion',
      alertId: 'health-migrations',
      alertKey: createHealthAlertKey('health-migrations', 'high', meta),
      detail: `Base en ${meta}; esperado ${EXPECTED_SCHEMA_MIGRATION_VERSION}.`,
      meta,
      metadata: { expectedMigrationVersion: EXPECTED_SCHEMA_MIGRATION_VERSION },
      severity: 'high',
      title: 'Migraciones',
    });
  }

  if (failedDeliveries.length > 0) {
    const meta = String(failedDeliveries.length);
    issues.push({
      actionLabel: 'Revisar canal',
      alertId: 'health-external-alerts',
      alertKey: createHealthAlertKey('health-external-alerts', 'medium', meta),
      detail: `${failedDeliveries.length} envio(s) externo(s) fallaron.`,
      meta,
      metadata: { count: failedDeliveries.length },
      severity: 'medium',
      title: 'Alertas externas',
    });
  }

  if (criticalProducts.length > 0) {
    const meta = String(criticalProducts.length);
    issues.push({
      actionLabel: 'Reponer stock',
      alertId: 'health-stock-critical',
      alertKey: createHealthAlertKey('health-stock-critical', 'high', meta),
      detail: `${criticalProducts.length} producto(s) activos estan en minimo o por debajo.`,
      meta,
      metadata: { count: criticalProducts.length },
      severity: 'high',
      title: 'Stock critico',
    });
  }

  const issueKeys = issues.map((issue) => issue.alertKey);
  const { data: acknowledgementRows } = issueKeys.length > 0
    ? await adminClient
      .from('operational_alert_acknowledgements')
      .select('alert_key,status,note,actor_email,updated_at')
      .eq('alert_source', 'health')
      .in('alert_key', issueKeys)
    : { data: [] as StoredAcknowledgement[] };
  const acknowledgements = (acknowledgementRows ?? []) as StoredAcknowledgement[];
  const acknowledgementByKey = new Map(acknowledgements.map((acknowledgement) => [
    acknowledgement.alert_key,
    acknowledgement,
  ]));
  const { data: existingRows } = issueKeys.length > 0
    ? await adminClient
      .from('operational_alert_events')
      .select('id,alert_key,status,first_seen_at,occurrence_count,last_notified_at')
      .eq('alert_source', 'health')
      .in('alert_key', issueKeys)
    : { data: [] as StoredAlertEvent[] };
  const existingByKey = new Map(((existingRows ?? []) as StoredAlertEvent[]).map((event) => [event.alert_key, event]));

  await Promise.all(issues.map(async (issue) => {
    const acknowledgement = acknowledgementByKey.get(issue.alertKey);
    const existing = existingByKey.get(issue.alertKey);
    const status = acknowledgement?.status ?? 'open';
    const isClosed = status === 'resolved' || status === 'ignored';
    const row = {
      acknowledged_at: acknowledgement?.updated_at ?? null,
      acknowledged_by: acknowledgement?.actor_email ?? null,
      acknowledgement_note: acknowledgement?.note ?? '',
      alert_id: issue.alertId,
      alert_key: issue.alertKey,
      alert_source: 'health',
      closed_at: isClosed ? acknowledgement?.updated_at ?? checkedAt : null,
      detail: issue.detail,
      last_seen_at: checkedAt,
      metadata: issue.metadata,
      occurrence_count: existing ? existing.occurrence_count + 1 : 1,
      severity: issue.severity,
      status,
      title: issue.title,
      updated_at: checkedAt,
    };

    if (existing) {
      await adminClient.from('operational_alert_events').update(row).eq('id', existing.id);
      return;
    }

    await adminClient.from('operational_alert_events').insert({
      ...row,
      first_seen_at: checkedAt,
    });
  }));

  const { data: activeHealthEvents } = await adminClient
    .from('operational_alert_events')
    .select('id,alert_key,status')
    .eq('alert_source', 'health')
    .in('status', ['open', 'reviewed'])
    .limit(200);
  const currentKeySet = new Set(issueKeys);
  const staleEvents = (activeHealthEvents ?? [])
    .filter((event) => !currentKeySet.has(String(event.alert_key)));

  await Promise.all(staleEvents.map((event) =>
    adminClient
      .from('operational_alert_events')
      .update({
        acknowledged_at: checkedAt,
        acknowledged_by: 'system@appmayda',
        acknowledgement_note: 'Auto-resuelta por el cron de salud.',
        closed_at: checkedAt,
        status: 'resolved',
        updated_at: checkedAt,
      })
      .eq('id', event.id),
  ));

  const eligibleIssues = issues.filter((issue) => {
    const acknowledgement = acknowledgementByKey.get(issue.alertKey);
    const existing = existingByKey.get(issue.alertKey);
    const lastNotifiedAt = Date.parse(existing?.last_notified_at ?? '');
    const isInCooldown = !Number.isNaN(lastNotifiedAt) && Date.now() - lastNotifiedAt < cooldownMs;

    return acknowledgement?.status !== 'resolved' && acknowledgement?.status !== 'ignored' && !isInCooldown;
  });
  let deliveries: DeliveryResult[] = [];

  if (eligibleIssues.length > 0) {
    const notification = {
      detail: eligibleIssues.map((issue) => `${issue.title}: ${issue.detail}`).join('\n'),
      id: `health-cron-${checkedAt.slice(0, 16)}`,
      severity: eligibleIssues.some((issue) => issue.severity === 'high') ? 'high' as const : 'medium' as const,
      title: 'Salud del sistema requiere atencion',
    };
    deliveries = await Promise.all(channels.map((channel) => dispatchChannel(channel, notification)));
    await adminClient.from('external_alert_deliveries').insert(deliveries.map((delivery) => ({
      actor_email: 'system@appmayda',
      channel: delivery.channel,
      error_message: delivery.errorMessage ?? null,
      notification_id: delivery.notificationId,
      payload: {
        issues: eligibleIssues,
        source: body.source ?? 'health-cron',
      },
      response_status: delivery.responseStatus ?? null,
      status: delivery.status,
    })));
    await adminClient
      .from('operational_alert_events')
      .update({
        last_notified_at: checkedAt,
        updated_at: checkedAt,
      })
      .eq('alert_source', 'health')
      .in('alert_key', eligibleIssues.map((issue) => issue.alertKey));
  }

  const runErrors = queryErrors.map(String);
  const runStatus = runErrors.length > 0
    ? 'failed'
    : issues.length > 0
      ? 'warning'
      : 'ok';
  const finishedAt = new Date().toISOString();
  const durationMs = Math.max(0, Date.parse(finishedAt) - checkedAtTimestamp);

  if (healthRunId) {
    await adminClient
      .from('operational_health_runs')
      .update({
        closed_stale_count: staleEvents.length,
        deliveries,
        duration_ms: durationMs,
        errors: runErrors,
        finished_at: finishedAt,
        issues,
        notified_issue_count: eligibleIssues.length,
        open_issue_count: issues.length,
        sent_count: deliveries.filter((delivery) => delivery.status === 'sent').length,
        status: runStatus,
        updated_at: finishedAt,
      })
      .eq('id', healthRunId);
  }

  return jsonResponse(200, {
    checkedAt,
    closedStaleCount: staleEvents.length,
    deliveries,
    healthRunId,
    notifiedIssueCount: eligibleIssues.length,
    openIssueCount: issues.length,
    runStatus,
    sentCount: deliveries.filter((delivery) => delivery.status === 'sent').length,
    source: runSource,
  });
});
