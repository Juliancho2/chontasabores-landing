import type { APIRoute } from 'astro';
import { servicio } from '../../../data/supabase';

export const prerender = false;

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

interface PresPayload {
  id?: unknown;
  size?: unknown;
  unit?: unknown;
  mayor?: unknown;
  activo?: unknown;
  orden?: unknown;
}

interface Payload {
  id?: unknown;
  title?: unknown;
  bg?: unknown;
  img?: unknown;
  alt?: unknown;
  desc?: unknown;
  activo?: unknown;
  orden?: unknown;
  presentaciones?: unknown;
}

const entero = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const texto = (v: unknown, min: number, max: number) => {
  const s = String(v ?? '').trim();
  return s.length >= min && s.length <= max ? s : null;
};

/** Valida y normaliza. Devuelve el error o el payload limpio. */
function validar(body: Payload) {
  const title = texto(body.title, 3, 100);
  if (!title) return { error: 'El título debe tener entre 3 y 100 caracteres.' };

  const bg = String(body.bg ?? '').trim();
  if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(bg)) {
    return { error: 'El color de fondo no es válido (usa #F04C43).' };
  }

  const img = String(body.img ?? '').trim();
  if (img.length > 500) return { error: 'La URL de la imagen es demasiado larga.' };

  const alt = String(body.alt ?? '').trim().slice(0, 150);
  const desc = String(body.desc ?? '').trim().slice(0, 600);
  const activo = body.activo !== false;
  const orden = entero(body.orden, 0, 9999) ?? 0;

  if (!Array.isArray(body.presentaciones) || body.presentaciones.length < 1) {
    return { error: 'Agrega al menos una presentación con su precio.' };
  }
  if (body.presentaciones.length > 12) return { error: 'Máximo 12 presentaciones.' };

  const presentaciones: Array<{
    id?: string;
    size: string;
    unit: number;
    mayor: number | null;
    activo: boolean;
    orden: number;
  }> = [];
  const vistos = new Set<string>();

  for (const raw of body.presentaciones as PresPayload[]) {
    const size = texto(raw.size, 1, 60);
    if (!size) return { error: 'Cada presentación necesita un nombre (ej. "500 ml · 548 gr").' };

    const clave = size.toLowerCase();
    if (vistos.has(clave)) return { error: `La presentación "${size}" está repetida.` };
    vistos.add(clave);

    const unit = entero(raw.unit, 1, 100_000_000);
    if (!unit) return { error: `El precio unitario de "${size}" no es válido.` };

    let mayor: number | null = null;
    if (raw.mayor !== null && raw.mayor !== undefined && String(raw.mayor).trim() !== '') {
      const m = entero(raw.mayor, 1, 100_000_000);
      if (!m) return { error: `El precio por mayor de "${size}" no es válido.` };
      if (m >= unit) return { error: `En "${size}" el precio por mayor debe ser menor que el unitario.` };
      mayor = m;
    }

    presentaciones.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : undefined,
      size,
      unit,
      mayor,
      activo: raw.activo !== false,
      orden: presentaciones.length + 1,
    });
  }

  return { title, bg, img, alt, desc, activo, orden, presentaciones };
}

/** Crea un producto nuevo con sus presentaciones. */
async function crear(body: Payload) {
  const supa = servicio()!;
  const v = validar(body);
  if ('error' in v) return json(400, { error: v.error });

  const { data: prod, error } = await supa
    .from('productos')
    .insert({
      title: v.title,
      bg: v.bg,
      img: v.img,
      alt: v.alt,
      descripcion: v.desc,
      activo: v.activo,
      orden: v.orden,
    })
    .select('id')
    .single();
  if (error) return json(500, { error: 'No se pudo guardar el producto: ' + error.message });

  const filas = v.presentaciones.map((p) => ({
    producto_id: prod.id,
    size: p.size,
    unit: p.unit,
    mayor: p.mayor,
    activo: p.activo,
    orden: p.orden,
  }));
  const { error: e2 } = await supa.from('presentaciones').insert(filas);
  if (e2) return json(500, { error: 'No se pudieron guardar los precios: ' + e2.message });

  return json(200, { ok: true });
}

/** Actualiza un producto; reemplaza sus presentaciones conservando los id. */
async function actualizar(body: Payload) {
  const supa = servicio()!;
  const id = String(body.id ?? '');
  if (!id) return json(400, { error: 'Falta el producto a actualizar.' });

  const v = validar(body);
  if ('error' in v) return json(400, { error: v.error });

  const { error } = await supa
    .from('productos')
    .update({
      title: v.title,
      bg: v.bg,
      img: v.img,
      alt: v.alt,
      descripcion: v.desc,
      activo: v.activo,
      orden: v.orden,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) return json(500, { error: 'No se pudo actualizar: ' + error.message });

  // Presentaciones existentes de ESTE producto (para no tocar las de otro).
  const { data: previas, error: e2 } = await supa
    .from('presentaciones')
    .select('id')
    .eq('producto_id', id);
  if (e2) return json(500, { error: 'No se pudieron leer los precios: ' + e2.message });

  const idsPrevias = new Set((previas ?? []).map((r) => String(r.id)));
  const conservar = new Set<string>();

  for (const p of v.presentaciones) {
    if (p.id && idsPrevias.has(p.id)) {
      const { error: e3 } = await supa
        .from('presentaciones')
        .update({ size: p.size, unit: p.unit, mayor: p.mayor, activo: p.activo, orden: p.orden })
        .eq('id', p.id)
        .eq('producto_id', id);
      if (e3) return json(500, { error: 'No se pudo actualizar un precio: ' + e3.message });
      conservar.add(p.id);
    } else {
      const { data: nueva, error: e4 } = await supa
        .from('presentaciones')
        .insert({
          producto_id: id,
          size: p.size,
          unit: p.unit,
          mayor: p.mayor,
          activo: p.activo,
          orden: p.orden,
        })
        .select('id')
        .single();
      if (e4) return json(500, { error: 'No se pudo agregar un precio: ' + e4.message });
      conservar.add(String(nueva.id));
    }
  }

  const borrar = [...idsPrevias].filter((x) => !conservar.has(x));
  if (borrar.length) {
    const { error: e5 } = await supa
      .from('presentaciones')
      .delete()
      .eq('producto_id', id)
      .in('id', borrar);
    if (e5) return json(500, { error: 'No se pudieron quitar precios: ' + e5.message });
  }

  return json(200, { ok: true });
}

async function eliminar(id: string) {
  const supa = servicio()!;
  const { error } = await supa.from('productos').delete().eq('id', id);
  if (error) return json(500, { error: 'No se pudo eliminar: ' + error.message });
  return json(200, { ok: true });
}

export const POST: APIRoute = async ({ request }) => {
  if (!servicio()) return json(503, { error: 'Falta configurar Supabase.' });
  let body: Payload;
  try {
    body = (await request.json()) as Payload;
  } catch {
    return json(400, { error: 'Petición inválida.' });
  }
  return body.id ? actualizar(body) : crear(body);
};

export const DELETE: APIRoute = async ({ url }) => {
  if (!servicio()) return json(503, { error: 'Falta configurar Supabase.' });
  const id = url.searchParams.get('id');
  if (!id) return json(400, { error: 'Falta el producto a eliminar.' });
  return eliminar(id);
};
