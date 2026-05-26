# AppMayda Cliente

Primera version de la app cliente para una tienda pequena, hecha con Expo y React Native.

## Funcionalidad actual

- Catalogo con categorias y busqueda.
- Filtros por recomendados, populares, precio, ofertas y stock.
- Detalle de producto.
- Carrito con cantidades.
- Checkout con nombre, telefono, direccion y metodo de pago.
- Pedido por WhatsApp con resumen completo.
- Carrito persistente en el dispositivo.
- Borrador local de ultimos pedidos para no perder ventas durante pruebas.
- Historial local de pedidos del cliente y opcion para repetir compras.
- Libreta de direcciones frecuentes, checkout rapido y repeticion de pedidos con control de stock.
- Cupon visible desde carrito y checkout, con sugerencias de reemplazo si un producto anterior no tiene stock.
- Seguimiento de estado de pedidos desde la app cliente.
- Estados visuales de produccion: carga, modo sin conexion y avisos de respaldo local.
- Servicios preparados para usar Supabase cuando agregues las credenciales.
- Descuento de stock al crear pedidos y restauracion al cancelar pedidos.
- Interfaz silenciosa: no usa audio, sonidos ni alertas sonoras.
- Esquema inicial de Supabase en `database/supabase-schema.sql`.

## Ejecutar

Usa Node `20.19.4`, que es la version fijada por `.nvmrc`, `package.json` y EAS para Expo SDK 54:

```bash
nvm install 20.19.4
nvm use 20.19.4
node -v
```

```bash
npm ci
npm run start
```

## Validar cambios

Antes de preparar un build, ejecuta la validacion completa:

```bash
npm run validate
```

Este comando revisa la app cliente, la app admin, tests de dominio y reglas criticas de negocio: catalogo publico sin costos internos, cupones validados en Supabase, refresco de sesion y parches precisos de pedidos admin.

Para publicar, usa la compuerta completa de release:

```bash
npm run release:preflight
```

Ademas de `validate`, revisa variables de produccion, secuencia de migraciones y un smoke test estatico de cliente/admin. El paso a paso esta en `docs/release-checklist.md`.

Para validar una base real de staging antes de publicar, configura `.env` con credenciales de Supabase staging y ejecuta:

```bash
npm run staging:supabase
```

Ese chequeo crea un pedido real, sube un comprobante privado, valida RLS, adjunta el comprobante por RPC, cancela el pedido desde admin y confirma que el stock se restaure.

Tambien puedes ejecutar solo los tests de dominio:

```bash
npm run test:domain
```

La suite cubre precios y cupones, transiciones de pedido, lectura segura de JSON local, validacion de checkout, centro de sincronizacion y el payload que se manda al RPC `create_customer_order`.

La suite E2E web usa Playwright. La primera vez instala Chromium para pruebas:

```bash
npx playwright install chromium
```

Luego puedes ejecutar:

```bash
npm run e2e:web
npm run e2e:visual
```

Los escenarios cubren cliente catalogo -> carrito -> cupon -> checkout, repeticion de pedido con reemplazos, consulta de estado por ID + telefono y admin login -> pedidos -> cambio de estado -> inventario.

La app tambien usa lectura segura de JSON local para que un dato corrupto en `AsyncStorage` no tumbe catalogo, carrito, favoritos, pedidos, promos, equipo, auditoria o inventario; si detecta datos invalidos, limpia esa clave y vuelve al respaldo disponible.

Los totales de checkout se calculan desde un motor compartido en `src/utils/pricing.ts`: subtotal, cupon, delivery y total salen de una sola fuente para que carrito, checkout, pedido guardado y WhatsApp no diverjan.

## App administrador

La app admin esta en `apps/admin-app` y genera otro APK con paquete Android `com.appmayda.admin`.

```bash
npm run admin:web
npm run admin:start
npm run admin:typecheck
```

Cuando Supabase esta configurado, el admin usa login con correo y contrasena. El modo local queda desactivado por defecto; para desarrollo sin Supabase activa `EXPO_PUBLIC_ENABLE_LOCAL_ADMIN=true` y define `EXPO_PUBLIC_ADMIN_DEMO_PIN` en `.env`.

El login admin incluye recuperacion de contrasena con Supabase Auth y senales visibles de modo seguro/local.

## Configurar WhatsApp

Coloca el numero de la tienda en `.env` con codigo de pais. Si queda vacio, WhatsApp se abre para elegir contacto manualmente.

```bash
EXPO_PUBLIC_BUSINESS_WHATSAPP=51987654321
```

## Activar Supabase

1. Crea un proyecto en Supabase.
2. Ejecuta `database/supabase-schema.sql` en el SQL editor. Este archivo crea tablas, RLS, auditoria, triggers de inventario y el RPC `create_customer_order` para pedidos transaccionales.
3. Si ya tenias una base creada, aplica primero las migraciones de `database/migrations` en orden numerico para llevarla al contrato actual sin recrearla.
4. Ejecuta `database/seed.sql` para cargar categorias y productos iniciales.
5. Crea un usuario administrador en Supabase Authentication.
6. Autoriza ese correo en el SQL editor:

```sql
insert into public.admin_users (email)
values ('admin@tu-tienda.com')
on conflict (email) do nothing;
```

Roles disponibles: `owner`, `seller`, `courier`.

```sql
insert into public.admin_users (email, role)
values
  ('dueno@tu-tienda.com', 'owner'),
  ('ventas@tu-tienda.com', 'seller'),
  ('reparto@tu-tienda.com', 'courier')
on conflict (email) do update
set role = excluded.role;
```

7. Copia `.env.example` como `.env` y completa:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu_anon_key
EXPO_PUBLIC_BUSINESS_WHATSAPP=51987654321
EXPO_PUBLIC_ENABLE_LOCAL_ADMIN=false
EXPO_PUBLIC_ADMIN_DEMO_PIN=
```

Si dejas Supabase vacio, la app sigue funcionando con datos locales. Para produccion, desactiva el registro publico en Supabase Auth y crea manualmente los usuarios administradores.

Las migraciones versionadas actuales cubren seguridad del catalogo publico, triggers de `updated_at`, reglas de cambio de estado de pedido, validacion server-side de cupones, Realtime, endurecimiento de permisos por rol, consistencia de inventario con parches por producto, rate limiting de RPCs publicos, registro de versiones en `schema_migrations`, auditoria de alertas externas en `external_alert_deliveries`, estado de alertas en `operational_alert_acknowledgements`, historial recurrente en `operational_alert_events` y bitacora de ejecuciones en `operational_health_runs`. Para una instalacion nueva puedes usar el schema completo; para una base existente aplica las migraciones y luego valida con `npm run validate`.

El cliente crea pedidos con `rpc/create_customer_order`: primero se valida cliente, zona de entrega, productos activos, descuento, delivery calculado por el servidor y stock; luego se crea la orden, se guardan los items y se descuenta inventario en una sola transaccion. Solo despues la app abre WhatsApp con un pedido ya registrado.

Los RPCs publicos `create_customer_order`, `get_customer_order_status` y `attach_customer_payment_proof` ejecutan rate limiting en Supabase con sujeto derivado del header local `X-AppMayda-Client-Id`, IP reenviada o telefono normalizado. Solo se guarda un hash por ventana para reducir exposicion de datos; cuando una ventana llega al limite se abre una alerta owner-only en `rpc_rate_limit_alerts`.

El dashboard admin tiene un panel de salud del sistema que consolida `rpc_rate_limit_alerts`, outbox fallido, errores recientes, backups, `schema_migrations`, comprobantes pendientes y entregas externas fallidas. Cada alerta muestra un runbook operativo y puede marcarse como revisada, resuelta o ignorada con actor, fecha y nota. Desde las alertas automaticas se puede disparar la Edge Function `dispatch-operational-alert`, que valida la sesion admin y envia avisos por webhook general, Slack, email o WhatsApp Business segun los secretos configurados en Supabase. Para vigilancia sin abrir el admin, despliega `run-operational-health-check` y agenda `npm run health:cron` en CI o Supabase Scheduled Functions; el historial muestra alertas pasadas, responsable, nota, tiempo abierta y recurrencias. Cada ejecucion queda registrada en `operational_health_runs`, incluso si todo esta OK, y el dead-man switch abre `health-cron-deadman` si la ultima corrida finalizada supera `APPMAYDA_HEALTH_DEADMAN_MINUTES`.

El catalogo publico lee desde la vista `catalog_products`, que solo expone productos activos y no incluye campos privados como costo. El admin sigue leyendo la tabla `products` completa con sesion autenticada y rol autorizado.

Los cupones se validan dos veces: la app calcula la experiencia visual, pero Supabase exige el `coupon_code`, confirma que el codigo coincide con la configuracion activa y recalcula el descuento antes de guardar el pedido.

El resumen enviado por WhatsApp incluye subtotal, descuento aplicado, delivery y total, usando los importes guardados del pedido para que una recompra o reenvio no cambie precios historicos.

Los comprobantes de pago de Yape/Plin se suben al bucket privado `payment-proofs`: la app pide primero una URL de subida firmada a la Edge Function `create-payment-proof-upload`, que valida `orderId + telefono`, metodo de pago y estado del pedido antes de emitir la ruta. La orden guarda solo la ruta interna del objeto y el admin abre la imagen mediante URL firmada temporal. El cliente nunca guarda ni comparte una URL publica permanente del comprobante.

La retencion de privacidad borra comprobantes antiguos ya cerrados y tambien objetos huerfanos del bucket `payment-proofs` que nunca quedaron enlazados a una orden.

El esquema incluye triggers para inventario: cada `order_item` descuenta stock y aumenta `sold_count`; cuando el admin cancela un pedido, el stock vuelve al producto. Los cambios admin sensibles tambien quedan auditados desde Supabase con triggers sobre pedidos, productos, inventario, caja, promociones y usuarios admin.

Las politicas RLS separan lectura y escritura por rol: auditoria es append-only para admins autenticados, movimientos de stock y compras ya no se pueden editar o borrar desde la API, y cambios criticos de pedido como estado, pago o repartidor deben pasar por RPCs auditados.

El centro de respaldo genera puntos de recuperacion manuales y automaticos con productos, pedidos, clientes, cierres de caja, inventario y auditoria. Cuando Supabase esta configurado, el owner tambien conserva snapshots en `admin_backup_runs` para recuperacion operativa.

La app registra errores de cliente y admin en `app_error_events` con pantalla, accion, entidad, version y severidad. El panel de reportes muestra los eventos recientes para soporte post-release.

Las tablas mutables principales (`products`, `orders` y `promotion_settings`) actualizan `updated_at` automaticamente al modificarse, para facilitar auditoria, sincronizacion y diagnostico.

Los estados de pedido siguen una ruta protegida: pendiente -> confirmado -> listo -> entregado, con cancelacion permitida solo antes de entregar. La app admin aplica esa regla en UI y Supabase la valida con un trigger para evitar saltos peligrosos o restauraciones de stock indebidas.

La app cliente puede consultar el estado de un pedido usando ID de pedido + telefono. Esto evita exponer publicamente todos los pedidos y permite que el comprador vea si esta pendiente, confirmado, listo, entregado o cancelado.

Si el cliente esta sin conexion, el pedido queda en cola local con estado pendiente de sincronizar. Cuando vuelve internet, la app reintenta subirlo a Supabase usando el mismo ID para evitar duplicados.

Cliente y admin muestran un Centro de Sincronizacion con pedidos en cola, fallidos, sincronizando y sincronizados. Desde ahi se puede reintentar manualmente y revisar un historial reciente de errores legibles.

La outbox local avanzada en `src/services/outboxService.ts` guarda acciones pendientes con prioridad, reintentos con backoff, estados de conflicto y siguiente intento programado. El ejecutor real en `src/services/outboxExecutorService.ts` procesa pedidos de cliente y acciones admin como cierres de caja, notas CRM, compras, ajustes de stock, cambios de estado y asignacion de repartidor. Las acciones secuenciales de stock y estado se guardan como operaciones independientes para no perder repeticiones, y las acciones atascadas en `syncing` se recuperan automaticamente para reintento. El admin tambien tiene resolucion de conflictos para usar la version local, descartar, reintentar o marcar resolucion manual.

El dashboard admin se conecta a Supabase Realtime para refrescar pedidos y productos sin recargar cuando cambian `orders` o `products`. Si no hay conexion o credenciales, muestra estado de respaldo y conserva el flujo local/outbox.

El inventario admin evita guardar el catalogo completo para acciones comunes: edicion, visibilidad y stock trabajan por producto. Las ediciones usan `updated_at` como control optimista para no pisar cambios recientes, y las reposiciones guardan compra + ajuste de stock mediante el RPC transaccional `record_purchase_restock`.

El dashboard incluye diagnostico de sincronizacion: outbox pendiente, acciones fallidas, cola vieja, ultimo exito/fallo y errores agrupados por entidad. Tambien permite exportar un CSV de diagnostico para soporte.

La interfaz nueva empieza a usar un design system interno en `src/components/ui`: `Button`, `Card`, `Badge`, `EmptyState`, `StatTile` y `SectionHeader`. La idea es migrar pantallas existentes poco a poco para reducir repeticion sin hacer un refactor riesgoso de golpe.

## Operacion admin

- Productos: seleccion multiple para mostrar, ocultar o sumar stock rapido.
- Productos: conciliacion de inventario compara stock local, snapshot Supabase, movimientos y outbox pendiente.
- Productos: cada ficha puede guardar costo para reportes de margen.
- Productos: historial por producto basado en movimientos de stock.
- Inventario: las entradas positivas de stock crean una base de compras/reposicion con proveedor, costo unitario y cantidad sugerida.
- Reportes: filtro por fechas, margen configurable de respaldo y exportacion CSV.
- Caja: el dashboard registra contado real por metodo de pago, calcula diferencia, guarda observaciones, muestra historial y exporta cierres CSV; con Supabase envia el cierre al RPC `close_cash_day`.
- Pedidos/stock: el admin usa RPCs para `change_order_status`, `cancel_order`, `assign_courier` y `adjust_stock`, manteniendo fallback local/outbox si falla la conexion o el servidor.
- Sincronizacion: los conflictos de outbox tienen acciones visibles para usar local, descartar, reintentar o resolver manualmente.
- Diagnostico: el dashboard agrupa errores tecnicos por pedido/producto y exporta un CSV de soporte.
- Realtime: pedidos nuevos, cambios de estado y stock bajo se actualizan en vivo con Supabase Realtime cuando esta configurado.
- Clientes: el CRM permite notas internas por telefono y mantiene historial, segmento, gasto total y productos favoritos.
- Roles: `owner` ve todo; `seller` opera productos, pedidos y clientes; `courier` queda enfocado en pedidos.
- Equipo: el `owner` puede crear, cambiar rol o quitar accesos admin desde el panel, siempre usando correos ya creados en Supabase Auth.
- Alertas operativas: el dashboard marca pedidos atrasados, pendientes por confirmar, listos para despacho, stock bajo y efectivo por cobrar.

## Produccion

- Usa `.env` local para `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` y `EXPO_PUBLIC_BUSINESS_WHATSAPP`; el archivo `.env` esta ignorado por Git.
- Mantén las dependencias alineadas con Expo SDK 54 usando `npx expo install --check`.
- Ejecuta `npm run validate` antes de exportar o compilar.
- Ejecuta `npm run release:preflight` antes de publicar un APK/AAB.
- Ejecuta `npm run staging:supabase` contra un proyecto Supabase staging real antes de tocar produccion.
- Si cambias `database/supabase-schema.sql`, vuelve a ejecutarlo en Supabase antes de probar produccion.
- El panel admin usa Supabase Auth cuando hay credenciales y guarda la sesion con `expo-secure-store` cuando la plataforma lo permite.
- Las sesiones admin se migran desde `AsyncStorage` a `SecureStore` cuando esta disponible y se elimina la copia legacy.
- La sesion admin intenta refrescarse automaticamente antes de vencer usando el `refresh_token` de Supabase Auth.
- En produccion, manten `EXPO_PUBLIC_ENABLE_LOCAL_ADMIN=false`; el modo local solo debe activarse para desarrollo controlado sin Supabase.
- Las politicas RLS separan permisos por rol: `owner` administra todo, `seller` gestiona catalogo y pedidos, `courier` solo opera pedidos.

## Builds con EAS

El repo incluye `eas.json` con perfiles `development`, `preview` y `production`. El perfil `production` genera Android App Bundle, usa canal `production` y fuerza el modo admin local apagado.

```bash
npm run release:preflight
npx eas build --profile preview --platform android
npx eas build --profile production --platform android
```

Para compilar el admin como proyecto separado:

```bash
cd apps/admin-app
npx eas build --profile preview --platform android
```
