import type { APIRoute } from 'astro';
import { actualizarEstadoPorLink } from '../../../data/ordenes';
import { verificarEvento, wompiCfg } from '../../../data/wompi';

export const prerender = false;

interface Evento {
  event?: string;
  data?: {
    transaction?: Trx;
  };
  /* Algunos eventos traen la transacción en la raíz en vez de en data */
  transaction?: Trx;
}

interface Trx {
  id?: string | number;
  status?: string;
  payment_link_id?: string | null;
}

/**
 * Recibe los eventos de Wompi (se configura en el dashboard de comercios).
 * Verifica el checksum antes de tocar nada y responde 200 siempre que el
 * evento sea auténtico (si no, Wompi reintenta hasta 3 veces).
 */
export const POST: APIRoute = async ({ request }) => {
  if (!wompiCfg()) return new Response('pagos sin configurar', { status: 503 });

  let body: Evento;
  try {
    body = (await request.json()) as Evento;
  } catch {
    return new Response('json invalido', { status: 400 });
  }

  const checksum = request.headers.get('x-event-checksum') ?? '';
  if (!verificarEvento(body, checksum)) {
    console.warn('webhook wompi: checksum inválido, evento ignorado');
    return new Response('checksum invalido', { status: 401 });
  }

  if (body.event === 'transaction.updated') {
    const trx = body.data?.transaction ?? body.transaction;
    const linkId = trx?.payment_link_id ? String(trx.payment_link_id) : null;
    const trxId = trx?.id ? String(trx.id) : '';
    const status = String(trx?.status ?? '');

    if (linkId && trxId) {
      const estado =
        status === 'APPROVED'
          ? ('pagada' as const)
          : status === 'DECLINED' || status === 'ERROR' || status === 'VOIDED'
            ? ('rechazada' as const)
            : ('pendiente' as const);
      try {
        const ref = await actualizarEstadoPorLink(linkId, estado, trxId);
        console.log(`webhook wompi: ${status} · link=${linkId} · orden=${ref ?? 'desconocida'}`);
      } catch (e) {
        console.error(e);
        return new Response('error interno', { status: 500 }); // Wompi reintenta
      }
    }
  }

  return new Response(JSON.stringify({ recibido: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
