# Maestro mobile flows

Estos flujos cubren el humo mobile que Playwright web no puede ver: login admin, franja operativa, checkout cliente, teclado, comprobante digital y offline/online.

## Requisitos

1. Instala Maestro en la maquina que ejecuta pruebas.
2. Instala en el dispositivo/emulador los builds con estos paquetes:
   - Cliente: `com.appmayda.cliente`
   - Admin: `com.appmayda.admin`
3. Para `admin-login.yaml`, usa un build de desarrollo o preview con:

```bash
EXPO_PUBLIC_ENABLE_LOCAL_ADMIN=true
EXPO_PUBLIC_ADMIN_DEMO_PIN=2468
```

4. Para produccion, corre el login admin con Supabase Auth real y conserva este flujo como smoke local/preview.

## Comandos

```bash
npm run mobile:e2e:check
npm run mobile:e2e:client
npm run mobile:e2e:admin
```

`client-checkout.yaml` inyecta `assets/icon.png` en la galeria con `addMedia` para que el picker tenga una imagen disponible. La seleccion real de galeria usa pasos opcionales porque Android puede exponer Google Photos, DocumentsUI o un selector del fabricante.
