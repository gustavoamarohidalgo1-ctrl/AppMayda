# Checklist de Release Seguro

Usa este flujo antes de publicar cliente o admin. La meta es detectar errores de configuracion, migraciones pendientes y pantallas rotas antes de crear el APK/AAB.

## 1. Preparar ambiente

1. Confirma que `.env` tenga valores reales de produccion:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu_anon_key
EXPO_PUBLIC_BUSINESS_WHATSAPP=51987654321
EXPO_PUBLIC_APP_ENV=production
EXPO_PUBLIC_FEATURE_FLAGS=
EXPO_PUBLIC_ENABLE_LOCAL_ADMIN=false
EXPO_PUBLIC_ADMIN_DEMO_PIN=
```

2. Verifica que `EXPO_PUBLIC_ENABLE_LOCAL_ADMIN` este en `false` y que `EXPO_PUBLIC_ADMIN_DEMO_PIN` quede vacio.
3. En Supabase, aplica las migraciones de `database/migrations` en orden numerico si tu base ya existe. Para una base nueva puedes ejecutar `database/supabase-schema.sql`. Confirma que `public.schema_migrations` incluya la ultima version local y que `public.operational_alert_acknowledgements`, `public.operational_alert_events` y `public.operational_health_runs` existan para guardar estado, historial y corridas.
4. Despliega las Edge Functions de comprobantes y alertas:

```bash
supabase functions deploy create-payment-proof-upload
supabase functions deploy create-product-image-upload
supabase functions deploy dispatch-operational-alert
supabase functions deploy run-operational-health-check
```

5. Configura en Supabase los secretos externos que uses para alertas operativas: `APPMAYDA_ALERT_WEBHOOK_URL`, `APPMAYDA_ALERT_SLACK_WEBHOOK_URL`, `APPMAYDA_ALERT_EMAIL_WEBHOOK_URL`, `APPMAYDA_ALERT_EMAIL_TO`, `APPMAYDA_ALERT_WHATSAPP_WEBHOOK_URL`, `APPMAYDA_ALERT_WHATSAPP_TO`, `APPMAYDA_HEALTH_CHECK_SECRET`, `APPMAYDA_HEALTH_ALERT_CHANNELS`, `APPMAYDA_HEALTH_ALERT_COOLDOWN_MINUTES` y `APPMAYDA_HEALTH_DEADMAN_MINUTES`.
6. Agenda la salud automatica cada 15 minutos con Supabase Scheduled Functions o GitHub Actions usando `npm run health:cron`. En GitHub configura `SUPABASE_HEALTH_URL`, `SUPABASE_HEALTH_ANON_KEY` y `APPMAYDA_HEALTH_CHECK_SECRET`.

## 2. Ejecutar compuerta local

La primera vez en una maquina nueva instala el navegador de pruebas:

```bash
npx playwright install chromium
```

```bash
npm run release:preflight
```

Ese comando ejecuta:

- `npm run validate`
- `npm run release:env`
- `npm run release:migrations`
- `npm run smoke`
- `npm run mobile:checklist`
- `npm run mobile:evidence`
- `npm run mobile:e2e:check`
- `npm run e2e:web`

No publiques si alguno falla.

En GitHub, cualquier rama `release/*` ejecuta ademas la compuerta `staging-release-gates`: instala dependencias, despliega las Edge Functions en staging, corre `npm run release:gates`, valida Supabase staging real, ejecuta el drill de backup/restauracion y dispara `npm run health:cron`. Configura el environment `staging` con estos secretos/variables antes de abrir una rama release:

- Secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_STAGING_PROJECT_REF`, `SUPABASE_STAGING_URL`, `SUPABASE_STAGING_ANON_KEY`, `SUPABASE_STAGING_SERVICE_ROLE_KEY`, `SUPABASE_STAGING_ADMIN_EMAIL`, `SUPABASE_STAGING_ADMIN_PASSWORD`, `APPMAYDA_HEALTH_CHECK_SECRET`.
- Vars: `EXPO_PUBLIC_BUSINESS_WHATSAPP`, `EXPO_PUBLIC_FEATURE_FLAGS`, `APPMAYDA_HEALTH_ALERT_CHANNELS`, `APPMAYDA_HEALTH_ALERT_COOLDOWN_MINUTES`, `APPMAYDA_HEALTH_DEADMAN_MINUTES`.

`npm run e2e:web` levanta cliente y admin en web, prueba catalogo -> carrito -> cupon -> checkout, repeticion de pedido con reemplazos, consulta de estado por ID + telefono, login admin local de pruebas, cambio de estado de pedido e inventario. El proyecto de Playwright `visual-smoke` tambien captura una pantalla y valida que la superficie principal renderice con dimensiones reales.

`npm run mobile:evidence` valida la plantilla de evidencia mobile real y, si existe `docs/mobile-real-test-evidence.json`, exige resultados `passed` y checks criticos en `true`. En CI o maquina de release usa `MOBILE_EVIDENCE_REQUIRED=true npm run mobile:evidence` para bloquear publicaciones sin evidencia.

`npm run mobile:e2e:check` valida que existan los flujos Maestro para cliente/admin y que cubran IDs criticos de checkout, comprobante, offline/online y franja operativa. Ejecuta `npm run mobile:e2e:client` y `npm run mobile:e2e:admin` en Android fisico/emulador antes de publicar.

## 3. Smoke test manual

1. Cliente: abre catalogo, agrega producto, aplica cupon visible desde carrito, cambia zona y entra a checkout.
2. Cliente: repite un pedido anterior y confirma que muestre reemplazos si un producto no tiene stock.
3. Cliente: consulta estado desde "Mis pedidos" usando ID y telefono.
4. Admin: inicia sesion, abre dashboard, productos, pedidos, inventario y diagnostico de sincronizacion.
5. Admin: confirma que no exista acceso por PIN local en produccion.
6. Mobile real: ejecuta la lista completa de `docs/mobile-release-checklist.md` en Android fisico para validar permisos, SecureStore, WhatsApp, teclado, edge-to-edge, offline/online y comprobantes. Guarda la evidencia en `docs/mobile-real-test-evidence.json` y corre `npm run mobile:evidence`.

## 4. Validar Supabase staging

Antes de publicar, apunta `.env` a un proyecto Supabase staging real que tenga el schema/migraciones aplicadas, catalogo con al menos un producto activo con stock y un usuario admin owner autorizado en `public.admin_users`.

```bash
EXPO_PUBLIC_SUPABASE_URL=https://tu-staging.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu_anon_key_staging
SUPABASE_STAGING_ADMIN_EMAIL=admin-staging@tu-tienda.com
SUPABASE_STAGING_ADMIN_PASSWORD=tu_password_staging
SUPABASE_STAGING_SERVICE_ROLE_KEY=tu_service_role_staging
SUPABASE_STAGING_CONFIRM=I_AM_USING_STAGING
SUPABASE_STAGING_SEED_CONFIRM=SEED_STAGING
SUPABASE_STAGING_ALERT_WEBHOOK_URL=https://hooks.example.com/staging-alerts
```

Para dejar staging con datos reales controlados, revisa `docs/staging-runbook.md` y ejecuta:

```bash
npm run staging:seed
```

Ejecuta:

```bash
npm run staging:supabase
```

Ejecuta el simulacro de backup/restauracion:

```bash
npm run staging:backup-drill
```

Tambien puedes correr seed + validacion con:

```bash
npm run staging:full
```

Ese chequeo confirma `schema_migrations`, crea un pedido real, valida que el stock baje, confirma que el upload directo al bucket este bloqueado, sube un comprobante mediante la Edge Function con URL firmada, confirma que RLS bloquee un `PATCH` anonimo directo, adjunta el comprobante por RPC con ID + telefono, cancela el pedido desde RPC admin, valida que el stock se restaure y comprueba que staging tiene datos restaurables de productos, pedidos, caja, clientes, pagos y stock. Si `SUPABASE_STAGING_ALERT_WEBHOOK_URL` esta configurado, envia un aviso externo cuando el smoke de staging falla.

## 5. Feature flags y rollout

Las funciones sensibles se controlan con `EXPO_PUBLIC_FEATURE_FLAGS`. Puedes usar formato compacto:

```bash
EXPO_PUBLIC_FEATURE_FLAGS=advanced_promotions=false,financial_reconciliation=true
```

O JSON para rollout por ambiente, rol, sucursal y usuario:

```bash
EXPO_PUBLIC_FEATURE_FLAGS={"cash_close_v2":{"enabled":true,"environments":["staging"],"roles":["owner"],"storeIds":["main"],"userEmails":["dueno@mayda.pe"]}}
```

El admin muestra cuantas flags estan activas y cuantas quedaron fuera de rollout en la franja operativa.

Si quieres comprobar tambien que la funcion de retencion exponga la limpieza de comprobantes huerfanos, agrega `SUPABASE_STAGING_RUN_RETENTION=true`. Ese paso puede borrar datos antiguos de staging segun la politica de retencion.

## 6. Build EAS

Cliente:

```bash
npx eas build --profile production --platform android
```

Admin:

```bash
cd apps/admin-app
npx eas build --profile production --platform android
```

El perfil `production` genera Android App Bundle, usa canal `production` y fuerza el modo admin local apagado.

## 7. Despues del build

1. Instala el artefacto en un dispositivo real.
2. Repite el smoke test manual con internet y luego con conexion inestable.
3. Crea un pedido de bajo valor, confirma que aparezca en Supabase y en admin.
4. Cancela o completa ese pedido desde admin y verifica que el cliente actualice estado.
5. Guarda el enlace del build, fecha, commit y responsable de publicacion.
