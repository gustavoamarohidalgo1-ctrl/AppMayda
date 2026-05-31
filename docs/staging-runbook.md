# Staging real end-to-end

Este flujo prepara un Supabase staging parecido a produccion sin tocar datos reales.

## Requisitos

1. Crea un proyecto Supabase separado para staging.
2. Aplica `database/supabase-schema.sql` o todas las migraciones de `database/migrations` en orden.
3. Despliega las Edge Functions:

```bash
supabase functions deploy create-payment-proof-upload
supabase functions deploy create-product-image-upload
supabase functions deploy dispatch-operational-alert
supabase functions deploy run-operational-health-check
```

4. Configura `.env` con valores del proyecto staging:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://tu-staging.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu_anon_key_staging
EXPO_PUBLIC_APP_ENV=staging
EXPO_PUBLIC_FEATURE_FLAGS=
SUPABASE_STAGING_ADMIN_EMAIL=admin-staging@tu-tienda.com
SUPABASE_STAGING_ADMIN_PASSWORD=tu_password_staging
SUPABASE_STAGING_SERVICE_ROLE_KEY=tu_service_role_staging
SUPABASE_STAGING_CONFIRM=I_AM_USING_STAGING
SUPABASE_STAGING_SEED_CONFIRM=SEED_STAGING
```

## Sembrar datos

```bash
npm run staging:seed
```

El seed crea o actualiza:

- usuario real en Supabase Auth para `SUPABASE_STAGING_ADMIN_EMAIL`;
- autorizacion owner en `public.admin_users`;
- tiendas `main` y `staging-norte`;
- categorias, productos con stock/costo y promociones;
- cliente, pedido, cierre de caja, movimiento de stock y evento de auditoria para probar recuperacion;
- `docs/staging-seed-manifest.json` con IDs sembrados.

## Validar punta a punta

```bash
npm run staging:supabase
```

La validacion inicia sesion con el admin real, confirma migraciones, crea un pedido cliente por RPC anonimo, valida stock, solicita URL firmada de Edge Function, sube comprobante, bloquea escrituras anonimas directas, adjunta comprobante por RPC, cambia estado con RPC admin y cancela restaurando stock.

Luego valida que staging tiene snapshot restaurable de productos, pedidos, caja, clientes, pagos y stock:

```bash
npm run staging:backup-drill
```

Para correr seed, Supabase real y recovery drill:

```bash
npm run staging:full
```

El drill escribe `docs/staging-backup-drill-report.json` con el resumen de datasets restaurables. Ese archivo queda ignorado por git.

## Corte seguro

Nunca uses service role de produccion. El script exige `SUPABASE_STAGING_CONFIRM=I_AM_USING_STAGING` y `SUPABASE_STAGING_SEED_CONFIRM=SEED_STAGING` para reducir el riesgo de apuntar al proyecto incorrecto.
