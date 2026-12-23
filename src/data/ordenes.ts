import { servicio, supabaseActivo } from './supabase';

// Re-export: el resto del proyecto lo importa desde aquí.
export { supabaseActivo };

export interface ItemOrden {
  k: string;
  nombre: string;
  size: string;
  unit: number;
  mayor: number;
  qty: number;
}

export interface ClienteOrden {
  nombre: string;
  celular: string;
  email: string;
  ciudad: string;
  nota: string;
}

export interface Orden {
  referencia: string;
  estado: 'pendiente' | 'pagada' | 'rechazada';
  items: ItemOrden[];
  cliente: ClienteOrden;
  unidades: number;
  total_cents: number;
  payment_link_id: string | null;
  transaccion_id: string | null;
}

/** Guarda una orden nueva en estado pendiente. Devuelve false si no hay Supabase. */
export async function crearOrden(o: Orden): Promise<boolean> {
  const supa = servicio();
  if (!supa) return false;
  const { error } = await supa.from('ordenes').insert({
    referencia: o.referencia,
    estado: o.estado,
    items: o.items,
    cliente: o.cliente,
    unidades: o.unidades,
    total_cents: o.total_cents,
    payment_link_id: o.payment_link_id,
  });
  if (error) throw new Error('ORDEN_NO_GUARDADA: ' + error.message);
  return true;
}

/** Registra el id del link de pago de Wompi sobre la orden creada. */
export async function vincularLinkPago(referencia: string, linkId: string): Promise<void> {
  const supa = servicio();
  if (!supa) return;
  await supa.from('ordenes').update({ payment_link_id: linkId }).eq('referencia', referencia);
}

/** Marca la orden como pagada (o rechazada) según el estado de la transacción. */
export async function actualizarEstadoPorLink(
  linkId: string,
  estado: Orden['estado'],
  transaccionId: string,
): Promise<string | null> {
  const supa = servicio();
  if (!supa) return null;
  const { data, error } = await supa
    .from('ordenes')
    .update({ estado, transaccion_id: transaccionId, actualizada_at: new Date().toISOString() })
    .eq('payment_link_id', linkId)
    .select('referencia')
    .maybeSingle();
  if (error) throw new Error('ORDEN_NO_ACTUALIZADA: ' + error.message);
  return data?.referencia ?? null;
}

export async function buscarOrden(referencia: string): Promise<Orden | null> {
  const supa = servicio();
  if (!supa) return null;
  const { data, error } = await supa
    .from('ordenes')
    .select('referencia, estado, items, cliente, unidades, total_cents, payment_link_id, transaccion_id')
    .eq('referencia', referencia)
    .maybeSingle();
  if (error) throw new Error('ORDEN_NO_LEIDA: ' + error.message);
  return (data as Orden) ?? null;
}
