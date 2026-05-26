-- Marketing campaign configuration for CRM segments.

alter table public.promotion_settings
add column if not exists whatsapp_templates jsonb not null default '{
  "nuevo": "Hola {nombre}, soy de {negocio}. Gracias por tu primera compra. Si necesitas reponer algo, te atendemos por aqui{cuponTexto}.",
  "inactivo": "Hola {nombre}, soy de {negocio}. Hace unos dias no compras con nosotros y queremos ayudarte con tu siguiente pedido{cuponTexto}.",
  "frecuente": "Hola {nombre}, soy de {negocio}. Ya tenemos novedades para tu proximo pedido, incluyendo {producto}{cuponTexto}.",
  "alto_valor": "Hola {nombre}, soy de {negocio}. Gracias por confiar tanto en nosotros. Hoy tenemos una seleccion especial para ti{cuponTexto}."
}'::jsonb;

alter table public.promotion_settings
add column if not exists inactive_customer_promotion jsonb not null default '{
  "active": true,
  "minDaysInactive": 21
}'::jsonb;

alter table public.promotion_settings
add column if not exists weekly_campaigns jsonb not null default '[
  { "id": "weekly-inactivos", "active": true, "dayOfWeek": 1, "segment": "inactivo", "title": "Recuperar inactivos" },
  { "id": "weekly-frecuentes", "active": true, "dayOfWeek": 3, "segment": "frecuente", "title": "Recompra frecuentes" },
  { "id": "weekly-alto-valor", "active": true, "dayOfWeek": 5, "segment": "alto_valor", "title": "Clientes alto valor" },
  { "id": "weekly-nuevos", "active": false, "dayOfWeek": 6, "segment": "nuevo", "title": "Bienvenida nuevos" }
]'::jsonb;
