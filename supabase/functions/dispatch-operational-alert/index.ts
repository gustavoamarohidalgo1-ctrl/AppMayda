import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type AlertChannel = 'email' | 'slack' | 'webhook' | 'whatsapp';

type OperationalNotificationPayload = {
  actionLabel?: string;
  count?: number;
  detail?: string;
  id?: string;
  severity?: string;
  title?: string;
};

type DeliveryResult = {
  channel: AlertChannel;
  errorMessage?: string;
  notificationId: string;
  responseStatus?: number;
  status: 'failed' | 'sent' | 'skipped';
};

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-appmayda-client-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

const createAlertMessage = (notification: OperationalNotificationPayload) =>
  [
    `[AppMayda] ${notification.title ?? 'Alerta operacional'}`,
    notification.detail ?? '',
    `Severidad: ${notification.severity ?? 'medium'}.`,
    `Accion: ${notification.actionLabel ?? 'Revisar panel'}.`,
  ].filter(Boolean).join('\n');

const createChannelBody = (channel: AlertChannel, notification: OperationalNotificationPayload, actorEmail: string) => {
  const text = createAlertMessage(notification);

  if (channel === 'slack') {
    return {
      text,
      username: 'AppMayda',
    };
  }

  if (channel === 'email') {
    return {
      body: text,
      subject: `[AppMayda] ${notification.title ?? 'Alerta operacional'}`,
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
    actorEmail,
    notification,
    text,
  };
};

const dispatchChannel = async (
  channel: AlertChannel,
  notification: OperationalNotificationPayload,
  actorEmail: string,
): Promise<DeliveryResult> => {
  const notificationId = notification.id ?? 'operational-alert';
  const url = Deno.env.get(channelEnv[channel])?.trim();

  if (!url) {
    return {
      channel,
      errorMessage: `${channelEnv[channel]} not configured`,
      notificationId,
      status: 'skipped',
    };
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(createChannelBody(channel, notification, actorEmail)),
    });

    return {
      channel,
      errorMessage: response.ok ? undefined : await response.text(),
      notificationId,
      responseStatus: response.status,
      status: response.ok ? 'sent' : 'failed',
    };
  } catch (error) {
    return {
      channel,
      errorMessage: error instanceof Error ? error.message : String(error),
      notificationId,
      status: 'failed',
    };
  }
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'method_not_allowed' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const bearerToken = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';

  if (!supabaseUrl || !anonKey || !serviceRoleKey || !bearerToken) {
    return jsonResponse(401, { error: 'not_authenticated' });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
    },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
    },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const actorEmail = userData.user?.email ?? '';

  if (userError || !actorEmail) {
    return jsonResponse(401, { error: 'not_authenticated' });
  }

  const { data: adminUser, error: adminError } = await adminClient
    .from('admin_users')
    .select('email, role')
    .eq('email', actorEmail)
    .maybeSingle();

  if (adminError || !adminUser || !['owner', 'seller'].includes(String(adminUser.role))) {
    return jsonResponse(403, { error: 'insufficient_admin_role' });
  }

  let body: {
    channels?: AlertChannel[];
    notification?: OperationalNotificationPayload;
  };

  try {
    body = await request.json();
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }

  const notification = body.notification;

  if (!notification?.id || !notification.title || !notification.detail) {
    return jsonResponse(400, { error: 'invalid_notification' });
  }

  const requestedChannels = body.channels?.length
    ? body.channels.filter((channel) => ['email', 'slack', 'webhook', 'whatsapp'].includes(channel))
    : (['webhook', 'slack', 'email', 'whatsapp'] satisfies AlertChannel[]);
  const deliveries = await Promise.all(
    requestedChannels.map((channel) => dispatchChannel(channel, notification, actorEmail)),
  );

  const deliveryRows = deliveries.map((delivery) => ({
    actor_email: actorEmail,
    channel: delivery.channel,
    error_message: delivery.errorMessage ?? null,
    notification_id: delivery.notificationId,
    payload: {
      notification,
    },
    response_status: delivery.responseStatus ?? null,
    status: delivery.status,
  }));
  const { data: storedDeliveries } = await adminClient
    .from('external_alert_deliveries')
    .insert(deliveryRows)
    .select('id,notification_id,channel,status,response_status,error_message,created_at');

  return jsonResponse(200, {
    deliveries: storedDeliveries ?? deliveries.map((delivery) => ({
      channel: delivery.channel,
      created_at: new Date().toISOString(),
      error_message: delivery.errorMessage ?? null,
      id: crypto.randomUUID(),
      notification_id: delivery.notificationId,
      response_status: delivery.responseStatus ?? null,
      status: delivery.status,
    })),
    sentCount: deliveries.filter((delivery) => delivery.status === 'sent').length,
  });
});
