import type { APIRoute } from 'astro';
import { buscarOrden } from '../../data/ordenes';

export const prerender = false;

/**
 * Estado liviano del pedido: lo usa /pago/resultado para refrescarse solo
 * mientras el webhook de Wompi no haya llegado.
 */
export const GET: APIRoute = async ({ url }) => {
  const ref = (url.searchParams.get('ref') ?? '').trim();
  if (!ref) return new Response(JSON.stringify({ estado: null }), { status: 200 });

  try {
    const orden = await buscarOrden(ref);
    return new Response(JSON.stringify({ estado: orden?.estado ?? null }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response(JSON.stringify({ estado: null }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
};
