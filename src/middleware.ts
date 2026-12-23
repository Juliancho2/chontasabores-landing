import type { MiddlewareHandler } from 'astro';
import { clienteAdmin, esAdmin } from './data/admin-auth';

const LOGIN = '/admin/login';
const API_LOGIN = '/api/admin/login';
const API_LOGOUT = '/api/admin/logout';

const json401 = () =>
  new Response(JSON.stringify({ error: 'No autorizado.' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * Protege el panel: cualquier ruta bajo /admin o /api/admin exige sesión
 * Supabase y además estar en la tabla `admins`. El resto del sitio (landing,
 * checkout, webhook, pagos) no se toca.
 */
export const onRequest: MiddlewareHandler = async (context, next) => {
  const path = context.url.pathname;
  const enPanel = path.startsWith('/admin') || path.startsWith('/api/admin');
  if (!enPanel) return next();

  const esLogin = path === LOGIN || path === API_LOGIN;
  const esLogout = path === API_LOGOUT;
  const esApi = path.startsWith('/api/');

  const supa = clienteAdmin(context);
  if (!supa) {
    if (esLogin) return next();
    if (esApi) return json401();
    return context.redirect(`${LOGIN}?e=config`);
  }

  const {
    data: { user },
  } = await supa.auth.getUser();

  // Sin sesión: el login y el logout siempre responden.
  if (!user) {
    if (esLogin || esLogout) return next();
    if (esApi) return json401();
    return context.redirect(LOGIN);
  }

  // Con sesión pero sin permiso: se cierra y se vuelve al login.
  if (!(await esAdmin(user.email))) {
    await supa.auth.signOut().catch(() => {});
    if (esApi) return json401();
    return context.redirect(`${LOGIN}?e=no-admin`);
  }

  // Ya autenticado y autorizado: entrar a /admin/login no tiene sentido.
  if (esLogin) return context.redirect('/admin');

  context.locals.admin = { email: user.email ?? '' };
  return next();
};
