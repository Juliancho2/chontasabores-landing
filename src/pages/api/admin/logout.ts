import type { APIRoute } from 'astro';
import { clienteAdmin } from '../../../data/admin-auth';

export const prerender = false;

/** Cierra la sesión y manda al login. Funciona como fetch y como <form>. */
export const POST: APIRoute = async (context) => {
  const supa = clienteAdmin(context);
  if (supa) await supa.auth.signOut().catch(() => {});
  return context.redirect('/admin/login', 303);
};
