import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { APIContext } from 'astro';
import { env } from './wompi';
import { servicio, supabaseActivo } from './supabase';

/* La anon key es la ideal para llamar a Auth; si no está configurada se usa
   la service key (también válida y SOLO vive en el servidor). */
function clave(): { url: string; key: string } | null {
  const url = env('SUPABASE_URL');
  const key = env('SUPABASE_ANON_KEY') || env('SUPABASE_SERVICE_KEY');
  return url && key ? { url, key } : null;
}

export const adminActivo = () => !!clave();

/**
 * Cliente de Supabase con la sesión guardada en cookies (patrón @supabase/ssr).
 * Se usa en el middleware y en los endpoints de login/logout.
 */
export function clienteAdmin(context: APIContext) {
  const cfg = clave();
  if (!cfg) return null;

  return createServerClient(cfg.url, cfg.key, {
    cookies: {
      // Astro 7 no expone cookies.getAll(): se leen desde la cabecera Cookie.
      getAll: () =>
        parseCookieHeader(context.request.headers.get('Cookie') ?? '').map(({ name, value }) => ({
          name,
          value: value ?? '',
        })),
      setAll: (cookies) => {
        try {
          cookies.forEach(({ name, value, options }) => context.cookies.set(name, value, options));
        } catch {
          /* en render estático no se pueden escribir cookies: se ignora */
        }
      },
    },
  });
}

/**
 * ¿Este correo está en la tabla `admins`? Se consulta con la service key
 * (la tabla no tiene policies, así que solo el servidor puede leerla).
 */
export async function esAdmin(email: string | undefined | null): Promise<boolean> {
  if (!email) return false;
  const supa = servicio();
  if (!supa || !supabaseActivo()) return false;

  const { data, error } = await supa.from('admins').select('email');
  if (error) {
    console.error('[admin] no se pudo leer la lista de administradores:', error.message);
    return false;
  }
  const buscado = email.trim().toLowerCase();
  return (data ?? []).some((r) => String(r.email).trim().toLowerCase() === buscado);
}
