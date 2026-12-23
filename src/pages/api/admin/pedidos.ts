import type { APIRoute } from 'astro';
import { servicio } from '../../../data/supabase';

export const prerender = false;

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const ESTADOS = ['pendiente', 'pagada', 'rechazada'] as const;

/**
 * Cambia el estado de un pedido a mano (útil cuando el webhook no llegó
 * o hay que corregir algo). No toca montos ni items.
 */
export const PATCH: APIRoute = async ({ request }) => {
  const supa = servicio();
  if (!supa) return json(503, { error: 'Falta configurar Supabase.' });

  let body: { referencia?: unknown; estado?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json(400, { error: 'Petición inválida.' });
  }

  const referencia = String(body.referencia ?? '').trim();
  const estado = String(body.estado ?? '');

  if (!referencia) return json(400, { error: 'Falta la referencia del pedido.' });
  if (!(ESTADOS as readonly string[]).includes(estado)) {
    return json(400, { error: 'Estado no válido.' });
  }

  const { data, error } = await supa
    .from('ordenes')
    .update({ estado, actualizada_at: new Date().toISOString() })
    .eq('referencia', referencia)
    .select('referencia')
    .maybeSingle();

  if (error) return json(500, { error: 'No se pudo actualizar: ' + error.message });
  if (!data) return json(404, { error: 'No encontramos ese pedido.' });

  return json(200, { ok: true });
};
