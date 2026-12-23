import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './wompi';

export const supabaseActivo = () => !!env('SUPABASE_URL') && !!env('SUPABASE_SERVICE_KEY');

let cliente: SupabaseClient | null = null;

/** Cliente con la service key. SOLO en el servidor: bypasea el RLS. */
export function servicio(): SupabaseClient | null {
  if (!supabaseActivo()) return null;
  if (!cliente) {
    cliente = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cliente;
}
