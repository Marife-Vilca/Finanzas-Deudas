import { todayISO, daysBetween, money } from './format.js';
import { DIAS_ALERTA_LIBRETA } from '../config.js';

const round2 = (n) => Math.round(n * 100) / 100;
const sumMontos = (rows) => round2(rows.reduce((s, r) => s + Number(r.monto), 0));

export const MODOS_ADELANTO = {
  reducir_monto: { label: 'Bajar el monto de las cuotas', corto: 'Bajó el monto de las cuotas' },
  reducir_plazo: { label: 'Terminar antes (menos cuotas)', corto: 'Redujo el número de cuotas' },
};

export function cuotaSugerida(montoFinanciado, numCuotas, recargoPct) {
  if (!(montoFinanciado > 0) || !(numCuotas > 0)) return 0;
  return Math.round((montoFinanciado * (1 + (recargoPct || 0) / 100)) / numCuotas);
}

export function totalesCompra({ precio = 0, inicial = 0, numCuotas = 0, montoCuota = 0 }) {
  const enCuotas = round2(numCuotas * montoCuota);
  const total = round2(inicial + enCuotas);
  const ganancia = round2(total - precio);
  return { enCuotas, total, ganancia, gananciaPorCuota: numCuotas ? round2(ganancia / numCuotas) : 0 };
}

export function estadoCuota(cuota, hoy = todayISO()) {
  if (cuota.pagada) return { key: 'pagada', label: 'Pagada', chip: 'chip--ok' };
  if (cuota.vence < hoy) return { key: 'vencida', label: 'Vencida', chip: 'chip--warn' };
  return { key: 'pendiente', label: 'Pendiente', chip: 'chip--neutral' };
}

export function resumenCompra(compra) {
  const cuotas = [...(compra.cuotas ?? [])].sort((a, b) => a.numero - b.numero);
  const adelantos = [...(compra.adelantos ?? [])].sort((a, b) => a.creado_en.localeCompare(b.creado_en));
  const pagadas = cuotas.filter((c) => c.pagada);
  const inicial = Number(compra.inicial || 0);
  const totalAdelantos = sumMontos(adelantos);
  const montoCuotas = sumMontos(cuotas);
  const pagadoCuotas = sumMontos(pagadas);
  const total = round2(inicial + montoCuotas + totalAdelantos);
  const cobrado = round2(inicial + pagadoCuotas + totalAdelantos);
  const deuda = round2(montoCuotas - pagadoCuotas);
  return {
    cuotas,
    adelantos,
    inicial,
    totalAdelantos,
    ahorroAdelantos: round2(adelantos.reduce((s, a) => s + Number(a.ahorro), 0)),
    pagadas: pagadas.length,
    total,
    cobrado,
    deuda,
    ganancia: round2(total - Number(compra.precio)),
    progreso: total > 0 ? cobrado / total : 0,
    proxima: cuotas.find((c) => !c.pagada) ?? null,
    cancelada: deuda <= 0,
    capitalPendiente: round2(deuda / (1 + Number(compra.tasa || 0))),
  };
}

export function simularAdelanto(compra, monto, modo) {
  const pendientes = [...(compra.cuotas ?? [])].filter((c) => !c.pagada).sort((a, b) => a.numero - b.numero);
  const tasa = Number(compra.tasa || 0);
  const saldo = sumMontos(pendientes);
  const capital = round2(saldo / (1 + tasa));
  const actuales = pendientes.map((c) => ({ numero: c.numero, monto: Number(c.monto) }));

  if (!pendientes.length) return { capital: 0, saldo: 0, cuotas: [], ahorro: 0, error: 'Esta compra ya no tiene cuotas pendientes.' };
  if (!(monto > 0)) return { capital, saldo, cuotas: actuales, ahorro: 0, vacio: true };
  if (monto > capital) return { capital, saldo, cuotas: actuales, ahorro: 0, error: `El adelanto no puede ser mayor a ${money(capital)}.` };

  const nuevoTotal = round2((capital - monto) * (1 + tasa));
  let cuotas = [];

  if (nuevoTotal > 0 && modo === 'reducir_monto') {
    const n = pendientes.length;
    const montoCuota = round2(nuevoTotal / n);
    cuotas = pendientes.map((c, i) => ({ numero: c.numero, monto: i === n - 1 ? round2(nuevoTotal - montoCuota * (n - 1)) : montoCuota }));
  } else if (nuevoTotal > 0) {
    const referencia = Math.max(...pendientes.map((c) => Number(c.monto)));
    const quedan = Math.ceil(nuevoTotal / referencia - 1e-9);
    cuotas = pendientes.slice(0, quedan).map((c, i) => ({
      numero: c.numero,
      monto: i < quedan - 1 ? referencia : round2(nuevoTotal - referencia * (quedan - 1)),
    }));
  }

  return { capital, saldo, nuevoTotal: Math.max(nuevoTotal, 0), cuotas, ahorro: round2(Math.max(saldo - monto - Math.max(nuevoTotal, 0), 0)) };
}

export function resumenLibreta(movimientos) {
  let saldo = 0;
  let prestado = 0;
  let pagado = 0;
  const filas = [...movimientos]
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creado_en.localeCompare(b.creado_en))
    .map((m) => {
      const monto = Number(m.monto);
      if (m.tipo === 'prestamo') { prestado += monto; saldo += monto; } else { pagado += monto; saldo -= monto; }
      return { ...m, monto, saldo: round2(saldo) };
    });
  return { filas, prestado: round2(prestado), pagado: round2(pagado), saldo: round2(saldo) };
}

export function alertaLibreta({ saldo, pagado, ultimoMovimiento }, hoy = todayISO()) {
  if (!ultimoMovimiento) return { texto: 'Sin movimientos', nivel: 'neutral' };
  if (saldo <= 0) return { texto: 'Saldado', nivel: 'ok' };
  const dias = daysBetween(ultimoMovimiento, hoy);
  const prefijo = pagado > 0 ? 'Último movimiento' : 'Aún no paga nada';
  return {
    texto: `${prefijo} · hace ${dias} ${dias === 1 ? 'día' : 'días'}`,
    nivel: dias > DIAS_ALERTA_LIBRETA ? 'warn' : 'neutral',
  };
}
