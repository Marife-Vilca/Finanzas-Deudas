import { supabase, unwrap } from '../lib/supabase.js';

export async function listarMovimientos(personaId) {
  return unwrap(await supabase
    .from('movimientos_libreta')
    .select('id, persona_id, tipo, monto, fecha, nota, creado_en')
    .eq('persona_id', personaId)
    .order('fecha')
    .order('creado_en'));
}

/** @param {{persona_id:string, tipo:'prestamo'|'pago', monto:number, fecha:string, nota?:string}} mov */
export async function registrarMovimiento(mov) {
  unwrap(await supabase.from('movimientos_libreta').insert({ ...mov, nota: mov.nota || null }));
}

export async function eliminarMovimiento(id) {
  unwrap(await supabase.from('movimientos_libreta').delete().eq('id', id));
}

export async function listarTodosMovimientos() {
  return unwrap(await supabase
    .from('movimientos_libreta')
    .select('id, persona_id, tipo, monto, fecha, nota, creado_en, persona:personas(nombre)')
    .order('fecha')
    .order('creado_en'));
}
