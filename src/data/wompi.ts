import { createHash } from 'node:crypto';

/** Lee una variable de entorno tanto en build como en runtime (Netlify Functions). */
export const env = (k: string): string => {
  const desdeMeta = (import.meta as unknown as { env?: Record<string, unknown> })
    .env?.[k];
  const desdeProcess =
    typeof process !== 'undefined' ? process.env?.[k] : undefined;
  const v = desdeProcess || desdeMeta;
  return typeof v === 'string' ? v.trim() : '';
};

export interface WompiCfg {
  base: string;
  privateKey: string;
  secretEventos: string;
  sandbox: boolean;
}

/** Configuración de Wompi. Devuelve null si aún no hay llaves (modo local sin llaves). */
export function wompiCfg(): WompiCfg | null {
  const privateKey = env('WOMPI_PRIVATE_KEY');
  if (!privateKey) return null;
  const sandbox = privateKey.startsWith('prv_test_')
  return {
    base: sandbox
      ? 'https://sandbox.wompi.co/v1'
      : 'https://production.wompi.co/v1',
    privateKey,
    secretEventos: env('WOMPI_EVENTS_SECRET'),
    sandbox,
  };
}

export interface LinkPago {
  linkId: string;
  url: string;
}

/**
 * Crea un link de pago de uso único por pedido (API de Payment Links).
 * https://docs.wompi.co/en/docs/colombia/links-de-pago/
 */
export async function crearLinkDePago(opts: {
  referencia: string;
  /** Total en PESOS (los precios del catálogo). Wompi exige centavos. */
  totalPesos: number;
  redirectUrl: string;
  descripcion: string;
}): Promise<LinkPago> {
  const cfg = wompiCfg();
  if (!cfg) throw new Error('WOMPI_SIN_LLAVES');
  console.log('[wompi debug]', cfg.base, cfg.privateKey.slice(0, 9), cfg.privateKey.slice(-4), cfg.privateKey.length);
  const res = await fetch(`${cfg.base}/payment_links`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.privateKey}`,
    },
    body: JSON.stringify({
      name: `Chonta Sabores · Pedido ${opts.referencia}`,
      description: opts.descripcion,
      single_use: true,
      collect_shipping: false,
      currency: 'COP',
      // Pesos → centavos (Wompi valida el monto en centavos, mínimo 150000).
      amount_in_cents: Math.round(opts.totalPesos * 100),
      redirect_url: opts.redirectUrl,
    }),
  });

  const body = (await res.json().catch(() => null)) as {
    data?: { id?: string };
    error?: { message?: string };
  } | null;

  const id = body?.data?.id;
  if (!res.ok || !id) {
    const detalle =
      body && typeof body === 'object' && 'error' in body
        ? JSON.stringify((body as { error: unknown }).error)
        : JSON.stringify(body);
    console.error(`[wompi] payment_links ${res.status}: ${detalle}`);
    throw new Error(body?.error?.message || `WOMPI_ERROR_${res.status}`);
  }
  return { linkId: String(id), url: `https://checkout.wompi.co/l/${id}` };
}

/* ------------------------------------------------------------------ */
/* Verificación de eventos (webhook)                                   */
/* https://docs.wompi.co/en/docs/colombia/eventos/                    */
/* checksum = SHA256( valores de signature.properties + timestamp +   */
/*                    secreto de eventos )                             */
/* ------------------------------------------------------------------ */

interface FirmaWompi {
  properties?: string[];
  checksum?: string;
  timestamp?: string | number;
}

interface EventoWompi {
  event?: string;
  timestamp?: string | number;
  /* `signature` puede venir en la raíz o dentro de `data` */
  data?: Record<string, unknown> & { signature?: FirmaWompi; timestamp?: string | number };
  signature?: FirmaWompi;
}

function valorEn(obj: Record<string, unknown> | undefined, path: string) {
  return path
    .split('.')
    .reduce<unknown>((acc, k) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[k] : undefined), obj);
}

/** Devuelve true si el evento viene realmente de Wompi (checksum válido). */
export function verificarEvento(body: EventoWompi, headerChecksum: string): boolean {
  const cfg = wompiCfg();
  if (!cfg?.secretEventos) return false;

  // La firma puede venir en la raíz (formato real de Wompi) o en data.signature.
  const sig = body?.signature ?? body?.data?.signature;
  const props = sig?.properties;
  if (!Array.isArray(props) || props.length === 0) return false;

  // El timestamp puede estar en signature.timestamp, en la raíz o en data.timestamp.
  const ts = sig?.timestamp ?? body?.timestamp ?? body?.data?.timestamp;

  const concatenado =
    props.map((p) => String(valorEn(body.data, p) ?? '')).join('') +
    String(ts ?? '') +
    cfg.secretEventos;

  const calculado = createHash('sha256').update(concatenado).digest('hex');
  const recibido = String(sig?.checksum ?? headerChecksum ?? '');
  const ok = calculado.toUpperCase() === recibido.trim().toUpperCase();
  if (!ok) {
    console.warn(
      `[wompi] checksum no coincide. props=${JSON.stringify(props)} ts=${ts} calc=${calculado} recv=${recibido}`,
    );
  }
  return ok;
}
