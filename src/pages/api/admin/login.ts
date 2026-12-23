import type { APIRoute } from 'astro';
import { adminActivo, clienteAdmin, esAdmin } from '../../../data/admin-auth';

export const prerender = false;

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export const POST: APIRoute = async (context) => {
  if (!adminActivo()) {
    return json(503, { error: 'El panel no está configurado en el servidor.' });
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = await context.request.json();
  } catch {
    return json(400, { error: 'Petición inválida.' });
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!email || !password) return json(400, { error: 'Escribe correo y contraseña.' });

  const supa = clienteAdmin(context);
  if (!supa) return json(503, { error: 'El panel no está configurado en el servidor.' });

  const { data, error } = await supa.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    return json(401, { error: 'Correo o contraseña incorrectos.' });
  }

  // La cuenta existe pero no está en `admins`: no entra.
  if (!(await esAdmin(data.user.email))) {
    await supa.auth.signOut().catch(() => {});
    return json(403, { error: 'Esta cuenta no está habilitada para el panel.' });
  }

  return json(200, { ok: true });
};
