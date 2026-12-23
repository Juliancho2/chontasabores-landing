# Panel de administración (Supabase Auth + RLS)

Tres secciones en `/admin`: **Inicio** (resumen), **Productos** (catálogo de la
landing) y **Pedidos** (consulta y cambio de estado). La landing y los pagos
leen los precios de Supabase, así que un cambio en el panel se refleja en el
sitio sin volver a desplegar.

## 1. Tablas y RLS

Supabase → **SQL Editor** → New query → pega todo el archivo
[`admin.sql`](./admin.sql) → **Run**.

Es idempotente: puedes ejecutarlo más de una vez. Crea:

| Tabla / recurso | Para qué | RLS |
| --- | --- | --- |
| `productos` | lo que muestra la landing | solo lectura pública de los activos |
| `presentaciones` | formatos y precios (en **pesos**) | solo lectura pública de los activos |
| `admins` | quién puede entrar al panel | cerrada (solo el servidor) |
| bucket `productos` | imágenes subidas desde el panel | lectura pública, subida solo desde el servidor |

Sin policies de escritura: **todas las escrituras las hace el servidor con la
service key**, que no está sujeta al RLS. La tabla `ordenes` (de los pagos)
sigue igual: RLS activo y sin policies.

## 2. Tu cuenta de admin

1. Supabase → **Authentication → Users → Add user**: correo + contraseña
   (marca *Auto Confirm User*).
2. **Recomendado:** Authentication → Sign In / Providers → Email → desmarca
   *Allow new users to sign up*, para que nadie más pueda registrarse.
3. Autoriza tu correo en el panel (cambia el correo del ejemplo):

   ```sql
   insert into public.admins (email) values ('tu@correo.com') on conflict do nothing;
   ```

   Puedes repetir ese `insert` con más correos para dar acceso a más personas.

## 3. Variables de entorno

No hacen falta variables nuevas: el panel usa `SUPABASE_URL` y
`SUPABASE_SERVICE_KEY` que ya están configuradas. Opcionalmente puedes agregar
`SUPABASE_ANON_KEY` (en Netlify y en `.env`); si está vacía se usa la service
key. Recuerda agregarlas también en **Netlify → Site configuration →
Environment variables** para producción.

## 4. Uso

- `https://TU-SITIO/admin/login` → correo y contraseña del paso 2.
- **Productos:** crear, editar, ocultar/publicar y eliminar. La imagen se sube
  al bucket `productos` (PNG, JPG, WEBP, AVIF o GIF, máx. 2,5 MB) o se pega
  una URL. Los precios van en **pesos** enteros (16000, no centavos). El precio
  *por mayor* aplica desde 6 unidades y debe ser menor que el unitario.
- **Pedidos:** filtra por estado y cambia a mano entre `pendiente`, `pagada` y
  `rechazada` (sirve si el webhook de Wompi no llegó). No toca montos.
- **Inicio:** totales, ingresos confirmados y últimos pedidos.

## Detalles técnicos

- **Sesión:** cookies httpOnly con `@supabase/ssr`; `src/middleware.ts` protege
  `/admin` y `/api/admin` (y verifica que el correo esté en `admins`).
- **Rutas SSR:** el panel, `/` (landing) y los API son `prerender = false`.
- **Precios:** `api/pagos.ts` arma el catálogo desde la BD por petición; si la
  BD falla responde 503 y no se cobra nada. La landing usa el catálogo estático
  de `src/data/productos.ts` solo de respaldo si Supabase no responde.
- **Clave del carrito:** `productoId|presentacionId`; los carritos viejos con
  `título|tamaño` siguen siendo válidos (el catálogo indexa ambas claves).
