import type { APIRoute } from 'astro';
import { supabaseActivo } from '../../data/ordenes';
import { wompiCfg } from '../../data/wompi';

export const prerender = false;

/** Prueba de vida del backend: reporta qué está configurado. */
export const GET: APIRoute = () => {
  const cfg = wompiCfg();
  return new Response(
    JSON.stringify({
      ok: true,
      wompi: !!cfg,
      sandbox: cfg?.sandbox ?? null,
      supabase: supabaseActivo(),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
};
