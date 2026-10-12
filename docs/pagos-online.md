# Pagos online (Wompi + Netlify + Supabase)

Flujo: carrito → "Pagar en línea" → datos de entrega → link de pago de Wompi →
al aprobarse, el webhook marca la orden como **pagada** y el cliente cae en
`/pago/resultado` con su pedido y el botón de WhatsApp ya precargado.

## 1. Cuenta de Wompi (comercios.wompi.co)

1. Crea la cuenta con el NIT del negocio y verifica los datos.
2. En **Configuración → Llaves**, copia:
   - `prv_test_...` (llave privada de prueba/sandbox)
   - `pub_test_...` (llave pública, no se usa con payment links)
3. En **Configuración → Secrets de integración**, copia el **secreto de eventos**.
4. En **Configuración → Eventos (webhooks)**, registra la URL del entorno:
   - Sandbox y Producción por separado:
     `https://TU-DOMINIO.netlify.app/api/webhook/wompi`

## 2. Base de datos en Supabase (supabase.com)

1. Crea el proyecto y copia la **URL** y la **service role key**.
2. En **SQL Editor**, ejecuta:

```sql
create table if not exists public.ordenes (
  id uuid primary key default gen_random_uuid(),
  referencia text unique not null,
  estado text not null default 'pendiente', -- pendiente | pagada | rechazada
  items jsonb not null default '[]'::jsonb,
  cliente jsonb not null default '{}'::jsonb,
  unidades int not null default 0,
  total_cents int not null default 0,
  payment_link_id text,
  transaccion_id text,
  created_at timestamptz not null default now(),
  actualizada_at timestamptz not null default now()
);
alter table public.ordenes enable row level security;
-- sin policies de lectura pública: solo el servidor accede con la service key
```

## 3. Variables de entorno en Netlify

Site configuration → Environment variables:

| Variable | Contenido |
| --- | --- |
| `WOMPI_PRIVATE_KEY` | `prv_test_...` (después la de producción) |
| `WOMPI_EVENTS_SECRET` | Secreto de eventos del dashboard de Wompi |
| `SUPABASE_URL` | URL del proyecto Supabase |
| `SUPABASE_SERVICE_KEY` | Service role key (nunca la anon key) |
| `SITE_URL` | `https://TU-DOMINIO.netlify.app` (para el retorno tras el pago) |

## 4. Desarrollo local

```bash
npm run dev            # el backend responde igual (sin llaves → 503 controlado)
curl http://localhost:4321/api/salud
```

Con `netlify dev` (opcional) replica el entorno real de funciones.

## 5. Puesta en marcha

1. Empieza en **sandbox**: llaves `*_test` + webhook de sandbox + tarjetas de
   prueba de Wompi. Recomiendo un pago real pequeño antes de producción.
2. Cuando pases a producción: cambia `WOMPI_PRIVATE_KEY` por `prv_prod_...`,
   registra el webhook de producción y actualiza `SITE_URL`.

## Notas

- Los precios **siempre** se calculan en el servidor (`src/pages/api/pagos.ts`)
  a partir de `src/data/productos.ts`; el navegador solo envía `k` y `qty`.
- El webhook valida el checksum SHA-256 documentado por Wompi
  (`signature.properties` + `timestamp` + secreto) antes de tocar la BD.
- Cada pedido crea un link de pago de uso único (`single_use: true`).
- Sin `SUPABASE_URL`/`WOMPI_PRIVATE_KEY`, el botón de pago responde con un
  mensaje claro ("Los pagos aún no están configurados…") en vez de romperse.
