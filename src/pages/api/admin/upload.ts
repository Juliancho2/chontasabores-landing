import type { APIRoute } from 'astro';
import { servicio } from '../../../data/supabase';

export const prerender = false;

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/* Límite generoso pero seguro para el payload de una función de Netlify. */
const MAX_BYTES = 2_500_000;

const EXTENSIONES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

/** Sube una imagen al bucket `productos` y devuelve su URL pública. */
export const POST: APIRoute = async ({ request }) => {
  const supa = servicio();
  if (!supa) return json(503, { error: 'Falta configurar Supabase.' });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json(400, { error: 'Petición inválida.' });
  }

  const archivo = form.get('imagen');
  if (!(archivo instanceof File)) return json(400, { error: 'Elige una imagen.' });

  const ext = EXTENSIONES[archivo.type];
  if (!ext) return json(400, { error: 'Formato no soportado. Usa PNG, JPG, WEBP, AVIF o GIF.' });
  if (archivo.size > MAX_BYTES) return json(400, { error: 'La imagen supera los 2,5 MB.' });

  const base = String(archivo.name ?? 'imagen')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'imagen';
  const ruta = `${Date.now()}-${base}.${ext}`;

  const { error } = await supa.storage
    .from('productos')
    .upload(ruta, new Uint8Array(await archivo.arrayBuffer()), {
      contentType: archivo.type,
      upsert: false,
    });
  if (error) return json(500, { error: 'No se pudo subir la imagen: ' + error.message });

  const { data } = supa.storage.from('productos').getPublicUrl(ruta);
  return json(200, { url: data.publicUrl });
};
