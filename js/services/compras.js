import { supabase, unwrap } from '../lib/supabase.js';
import { todayISO } from '../lib/format.js';

const COMPRA_COLUMNS = [
  'id, persona_id, producto, tienda, precio, inicial, tasa, num_cuotas, monto_cuota, fecha_compra, primera_cuota, nota',
  'cuotas(id, numero, monto, vence, pagada, fecha_pago)',
  'adelantos(id, monto, fecha, modo, ahorro, nota, creado_en)',
].join(', ');

export async function listarPorPersona(personaId) {
  return unwrap(await supabase
    .from('compras')
    .select(COMPRA_COLUMNS)
    .eq('persona_id', personaId)
    .order('fecha_compra', { ascending: false }));
}

export async function crearCompra(compra) {
  return unwrap(await supabase.from('compras').insert(compra).select('id').single());
}

export async function eliminarCompra(id) {
  unwrap(await supabase.from('compras').delete().eq('id', id));
}

export async function marcarCuota(cuotaId, pagada) {
  unwrap(await supabase
    .from('cuotas')
    .update({ pagada, fecha_pago: pagada ? todayISO() : null })
    .eq('id', cuotaId));
}

export async function registrarAdelanto({ compraId, monto, fecha, modo, nota }) {
  return unwrap(await supabase.rpc('registrar_adelanto', {
    p_compra_id: compraId,
    p_monto: monto,
    p_fecha: fecha,
    p_modo: modo,
    p_nota: nota || null,
  }));
}

export async function deshacerAdelanto(adelantoId) {
  unwrap(await supabase.rpc('deshacer_adelanto', { p_adelanto_id: adelantoId }));
}

export async function todasLasCuotas() {
  return unwrap(await supabase
    .from('cuotas')
    .select('id, numero, monto, vence, pagada, fecha_pago, compra:compras!inner(id, producto, tienda, total_cuotas:cuotas(count), persona:personas!inner(id, nombre, telefono))')
    .order('vence'));
}

export async function cuotasPorCobrar(hastaISO) {
  return unwrap(await supabase
    .from('cuotas')
    .select('id, numero, monto, vence, pagada, compra:compras!inner(id, producto, total_cuotas:cuotas(count), persona:personas!inner(id, nombre, telefono))')
    .eq('pagada', false)
    .lte('vence', hastaISO)
    .order('vence'));
}

export async function cuotasDelPeriodo({ start, end }) {
  return unwrap(await supabase
    .from('cuotas')
    .select('id, numero, monto, vence, pagada, compra:compras!inner(id, producto, tienda, num_cuotas, total_cuotas:cuotas(count), persona:personas!inner(id, nombre))')
    .or(`and(vence.gte.${start},vence.lte.${end}),and(pagada.eq.false,vence.lt.${start})`)
    .order('vence'));
}
