# Checklist Mobile Real

Usa esta lista antes de publicar un APK/AAB de cliente o admin. La suite web cubre flujos principales, pero no reemplaza una prueba en Android fisico.

## Automatizacion Maestro

Antes de la revision manual, ejecuta el chequeo estatico y, cuando tengas un Android fisico/emulador con los APK instalados, corre los flujos Maestro:

```bash
npm run mobile:e2e:check
npm run mobile:e2e:client
npm run mobile:e2e:admin
```

Los flujos viven en `.maestro/`: `.maestro/client-checkout.yaml` cubre checkout cliente con Yape/comprobante, `.maestro/client-offline-online.yaml` cubre offline/online y `.maestro/admin-login.yaml` cubre login admin con franja operativa. El flujo admin local requiere un build preview/desarrollo con `EXPO_PUBLIC_ENABLE_LOCAL_ADMIN=true` y `EXPO_PUBLIC_ADMIN_DEMO_PIN=2468`; en produccion valida Supabase Auth real manualmente.

## Evidencia obligatoria

Registra esta evidencia antes de aprobar el build:

- modelo del dispositivo y version de Android;
- ID del build, perfil EAS y fecha;
- resultado Maestro para cliente/admin;
- captura o video de checkout con comprobante, admin login, offline/online y edge-to-edge;
- responsable de la prueba y notas de fallos/reintentos.

Copia `docs/mobile-real-test-evidence.example.json` como `docs/mobile-real-test-evidence.json`, completa los campos reales y ejecuta:

```bash
npm run mobile:evidence
```

Para hacer obligatoria la evidencia en una maquina de release o CI, usa:

```bash
MOBILE_EVIDENCE_REQUIRED=true npm run mobile:evidence
```

## Cliente Android

1. Instala el build en un Android fisico con datos limpios.
2. Abre catalogo, carrito, checkout y pedidos con internet estable.
3. Agrega un producto, cambia cantidad, aplica cupon y confirma que total, descuento y delivery coincidan.
4. Selecciona Yape o Plin, adjunta una imagen desde galeria y confirma que el permiso diga que solo se usa para comprobantes de pago.
5. Crea un pedido con comprobante y confirma que WhatsApp abre el resumen correcto.
6. Repite el flujo sin conexion: crea pedido local, vuelve online y reintenta sincronizacion sin duplicar.
7. Consulta estado por ID + telefono.
8. Revisa teclado en checkout: ningun campo queda tapado y el boton principal sigue alcanzable.
9. Revisa edge-to-edge: barra superior, tabs y dock de carrito no chocan con barra de sistema.

## Admin Android

1. Instala el build admin en un Android fisico con datos limpios.
2. Inicia sesion Supabase; confirma que no exista acceso por PIN local en produccion.
3. Cierra y abre la app para validar persistencia de sesion con SecureStore.
4. Cambia estado de un pedido por RPC y confirma historial/auditoria visible.
5. Asigna repartidor, ETA y nota interna.
6. Abre comprobante Yape/Plin desde pedidos y confirma que usa URL firmada temporal.
7. Cambia conexion offline/online y valida outbox, reintento y aviso visible de respaldo local.
8. Abre productos, caja, reportes, clientes, equipo, respaldo y salud operacional.
9. Prueba WhatsApp/correo desde paneles operativos.

## Corte De Publicacion

No publicar si falla cualquiera de estos puntos:

- Permisos de fotos o SecureStore no funcionan en dispositivo.
- WhatsApp no abre el pedido o contacto esperado.
- El admin muestra datos locales sin aviso visible despues de un fallo remoto.
- Un cambio critico de pedido evita RPC/auditoria.
- El teclado tapa campos o botones principales.
- Hay solapes visuales por edge-to-edge.
