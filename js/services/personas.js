import { supabase, unwrap } from '../lib/supabase.js';

const toNumbers = (row) => ({
  ...row,
  total_cobrar: Number(row.total_cobrar),
  ganancia: Number(row.ganancia),
  cobrado: Number(row.cobrado),
  deuda_cuotas: Number(row.deuda_cuotas),
  prestado_libreta: Number(row.prestado_libreta),
  pagado_libreta: Number(row.pagado_libreta),
  saldo_libreta: Number(row.saldo_libreta),
});

export async function listarResumen() {
  const rows = unwrap(await supabase.from('v_resumen_personas').select('*').order('nombre'));
  return rows.map(toNumbers);
}

export async function obtenerResumen(id) {
  const row = unwrap(await supabase.from('v_resumen_personas').select('*').eq('id', id).maybeSingle());
  return row ? toNumbers(row) : null;
}

export async function crearPersona({ nombre, telefono }) {
  return unwrap(await supabase
    .from('personas')
    .insert({ nombre, telefono: telefono || null })
    .select('id, nombre')
    .single());
}

export async function actualizarPersona(id, { nombre, telefono }) {
  unwrap(await supabase.from('personas').update({ nombre, telefono: telefono || null }).eq('id', id));
}

export async function eliminarPersona(id) {
  unwrap(await supabase.from('personas').delete().eq('id', id));
}
