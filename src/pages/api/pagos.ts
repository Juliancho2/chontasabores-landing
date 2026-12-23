import type { APIRoute } from 'astro';
import { productos } from '../../data/productos';
import { crearOrden, supabaseActivo, vincularLinkPago, type ItemOrden } from '../../data/ordenes';
import { crearLinkDePago, env, wompiCfg } from '../../data/wompi';

export const prerender = false;

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const aNum = (s: string) => parseInt(String(s).replace(/\D/g, ''), 10) || 0;

/* Catálogo de referencia: los precios SIEMPRE se calculan aquí, nunca en el navegador. */
const catalogo = new Map<string, { nombre: string; size: string; unit: number; mayor: number }>();
for (const p of productos) {
  for (const f of p.formats) {
    catalogo.set(`${p.title}|${f.size}`, {
      nombre: p.title,
      size: f.size,
      unit: aNum(f.unit),
      mayor: f.mayor ? aNum(f.mayor) : 0,
    });
  }
}

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
// Los montos del catálogo van en PESOS. Wompi exige mínimo 150000 centavos
// (= $1.500); usamos $2.000 como mínimo práctico.
const MINIMO_PESOS = 2000;

interface Peticion {
  items?: Array<{ k?: unknown; qty?: unknown }>;
  cliente?: Record<string, unknown>;
}

export const POST: APIRoute = async ({ request, url }) => {
  if (!wompiCfg()) {
    return json(503, { error: 'Los pagos aún no están configurados en el servidor.' });
  }
  if (!supabaseActivo()) {
    return json(503, { error: 'Falta configurar la base de datos de pedidos.' });
  }

  let body: Peticion;
  try {
    body = (await request.json()) as Peticion;
  } catch {
    return json(400, { error: 'Petición inválida.' });
  }

  const c = (body.cliente ?? {}) as Record<string, string | undefined>;
  const nombre = String(c.nombre ?? '').trim();
  const celular = String(c.celular ?? '').trim();
  const email = String(c.email ?? '').trim();
  const ciudad = String(c.ciudad ?? '').trim();
  const nota = String(c.nota ?? '').trim().slice(0, 300);

  if (nombre.length < 3 || nombre.length > 80) return json(400, { error: 'Escribe tu nombre completo.' });
  if (!/^[\d\s+()-]{7,16}$/.test(celular)) return json(400, { error: 'El celular no parece válido.' });
  if (!emailOk(email)) return json(400, { error: 'El correo no parece válido.' });
  if (ciudad.length < 2 || ciudad.length > 60) return json(400, { error: 'Indica tu ciudad.' });

  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length < 1 || items.length > 40) return json(400, { error: 'El carrito no es válido.' });

  const lineas: ItemOrden[] = [];
  for (const it of items) {
    const cat = catalogo.get(String(it?.k ?? ''));
    const qty = Number(it?.qty);
    if (!cat || !Number.isInteger(qty) || qty < 1 || qty > 999) {
      return json(400, { error: 'Hay un producto no válido en el carrito.' });
    }
    lineas.push({ k: String(it.k), nombre: cat.nombre, size: cat.size, unit: cat.unit, mayor: cat.mayor, qty });
  }

  const unidades = lineas.reduce((a, l) => a + l.qty, 0);
  const totalPesos = lineas.reduce(
    (a, l) => a + (l.mayor > 0 && l.qty >= 6 ? l.mayor : l.unit) * l.qty,
    0,
  );
  if (unidades > 200) return json(400, { error: 'Máximo 200 unidades por pedido.' });
  if (totalPesos < MINIMO_PESOS) return json(400, { error: 'El mínimo para pagar en línea es $2.000.' });

  const referencia =
    'CS' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  const base = env('SITE_URL') || url.origin;

  try {
    await crearOrden({
      referencia,
      estado: 'pendiente',
      items: lineas,
      cliente: { nombre, celular, email, ciudad, nota },
      unidades,
      // Ojo: la columna se llama total_cents pero guarda PESOS (así la
      // muestra la página de resultado). No cambiar sin migrar la BD.
      total_cents: totalPesos,
      payment_link_id: null,
      transaccion_id: null,
    });
  } catch (e) {
    console.error(e);
    return json(500, { error: 'No pudimos guardar tu pedido. Intenta de nuevo.' });
  }

  try {
    const link = await crearLinkDePago({
      referencia,
      totalPesos,
      redirectUrl: `${base}/pago/resultado?ref=${referencia}`,
      descripcion: lineas
        .map((l) => `${l.qty} x ${l.nombre} (${l.size})`)
        .join(', ')
        .slice(0, 200),
    });
    await vincularLinkPago(referencia, link.linkId);
    return json(200, { url: link.url, referencia });
  } catch (e) {
    console.error(e);
    return json(502, { error: 'No pudimos iniciar el pago con Wompi. Intenta de nuevo en unos minutos.' });
  }
};
