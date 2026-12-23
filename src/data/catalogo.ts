import { productos as estaticos, type Producto, type Presentacion } from './productos';
import { servicio, supabaseActivo } from './supabase';

/* Los precios de la BD van en PESOS (enteros); para la landing se muestran
   como "$16.000", que es el formato que ya esperan tarjeta y carrito. */
const cop = new Intl.NumberFormat('es-CO');
const money = (n: number) => '$' + cop.format(n);

export interface EntradaCatalogo {
  nombre: string;
  size: string;
  unit: number;
  mayor: number;
}

interface FilaPresentacion {
  id: string;
  size: string;
  unit: number;
  mayor: number | null;
  activo: boolean;
  orden: number;
}

interface FilaProducto {
  id: string;
  title: string;
  bg: string;
  img: string;
  alt: string;
  descripcion: string;
  activo: boolean;
  orden: number;
  presentaciones?: FilaPresentacion[] | null;
}

const SELECT =
  'id, title, bg, img, alt, descripcion, activo, orden, presentaciones(id, size, unit, mayor, activo, orden)';

/** Lanza si no hay Supabase configurado o la consulta falla. */
async function leerFilas(): Promise<FilaProducto[]> {
  if (!supabaseActivo()) throw new Error('SIN_SUPABASE');
  const supa = servicio();
  if (!supa) throw new Error('SIN_SUPABASE');
  const { data, error } = await supa
    .from('productos')
    .select(SELECT)
    .order('orden', { ascending: true });
  if (error) throw new Error('BD_PRODUCTOS: ' + error.message);
  return (data ?? []) as unknown as FilaProducto[];
}

const presentacionesVisibles = (ps: FilaPresentacion[]) =>
  ps.filter((p) => p.activo).sort((a, b) => a.orden - b.orden);

/**
 * Productos para la landing. Si Supabase no está configurado o la consulta
 * falla, usa el catálogo estático de respaldo para no dejar la página en blanco.
 * (Que la BD esté vacía a propósito SÍ se respeta: se muestra la sección vacía.)
 */
export async function getProductos(): Promise<Producto[]> {
  let filas: FilaProducto[];
  try {
    filas = await leerFilas();
  } catch (e) {
    console.warn('[catalogo] catálogo estático de respaldo:', (e as Error).message);
    return estaticos;
  }

  return filas
    .filter((f) => f.activo)
    .map((f) => ({
      id: f.id,
      title: f.title,
      bg: f.bg,
      img: f.img,
      alt: f.alt,
      desc: f.descripcion,
      formats: presentacionesVisibles(f.presentaciones ?? []).map(
        (p): Presentacion => ({
          id: p.id,
          size: p.size,
          unit: money(p.unit),
          mayor: p.mayor ? money(p.mayor) : undefined,
        }),
      ),
    }))
    .filter((p) => p.formats.length > 0);
}

/**
 * Catálogo de precios para `api/pagos.ts`: SIEMPRE de la BD, con precios en
 * pesos ya resueltos. Lanza si la BD no está disponible (el pago no procede).
 *
 * Se indexa por dos claves:
 *   · `${productoId}|${presentacionId}` → la que emite la landing (estable)
 *   · `${titulo}|${size}`               → compatibilidad con carritos viejos
 */
export async function getCatalogo(): Promise<Map<string, EntradaCatalogo>> {
  const filas = await leerFilas();
  const mapa = new Map<string, EntradaCatalogo>();

  for (const f of filas.filter((x) => x.activo)) {
    for (const p of presentacionesVisibles(f.presentaciones ?? [])) {
      const entrada: EntradaCatalogo = {
        nombre: f.title,
        size: p.size,
        unit: p.unit,
        mayor: p.mayor ?? 0,
      };
      mapa.set(`${f.id}|${p.id}`, entrada);
      mapa.set(`${f.title}|${p.size}`, entrada);
    }
  }
  return mapa;
}
