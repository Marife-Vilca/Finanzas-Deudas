
import { money, fmtDate, todayISO } from '../lib/format.js';
import { resumenCompra, estadoCuota } from '../lib/calc.js';
import { APP_NAME } from '../config.js';

const JSPDF_URL = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm';
const GREEN = [21, 128, 61];
const TEXT = [15, 23, 42];
const MUTED = [100, 116, 139];
const LINE = [229, 231, 235];

let jsPDFPromise;
const loadJsPDF = () => (jsPDFPromise ??= import(JSPDF_URL).then((m) => m.jsPDF));

const slug = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

export async function generarRecibo({ persona, compra }) {
  const jsPDF = await loadJsPDF();
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });
  const resumen = resumenCompra(compra);
  const W = doc.internal.pageSize.getWidth();
  const M = 12;
  let y = 0;

  // Encabezado
  doc.setFillColor(...GREEN);
  doc.rect(0, 0, W, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold').setFontSize(15).text(APP_NAME, M, 12);
  doc.setFont('helvetica', 'normal').setFontSize(9).text('Estado de cuenta', M, 18);
  doc.text(`Emitido: ${fmtDate(todayISO())}`, W - M, 18, { align: 'right' });

  // Datos
  y = 36;
  doc.setTextColor(...MUTED).setFontSize(8).text('CLIENTE', M, y);
  doc.text('COMPRA', W / 2, y);
  doc.setTextColor(...TEXT).setFont('helvetica', 'bold').setFontSize(11);
  doc.text(persona.nombre, M, y + 6);
  doc.text(compra.producto, W / 2, y + 6, { maxWidth: W / 2 - M });
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...MUTED);
  doc.text(`${compra.tienda} · ${fmtDate(compra.fecha_compra)}`, W / 2, y + 11);

  // Tabla de cuotas
  y += 22;
  const cols = [M, M + 22, M + 62, W - M];
  doc.setFillColor(248, 250, 249).rect(M - 2, y - 5, W - 2 * M + 4, 8, 'F');
  doc.setFontSize(8).setTextColor(...MUTED).setFont('helvetica', 'bold');
  doc.text('N.º', cols[0], y);
  doc.text('VENCE', cols[1], y);
  doc.text('ESTADO', cols[2], y);
  doc.text('MONTO', cols[3], y, { align: 'right' });
  y += 8;

  doc.setFont('helvetica', 'normal').setFontSize(9);
  for (const c of resumen.cuotas) {
    if (y > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); y = 20; }
    const estado = estadoCuota(c);
    doc.setTextColor(...TEXT).text(`Cuota ${c.numero}`, cols[0], y);
    doc.text(fmtDate(c.vence), cols[1], y);
    doc.setTextColor(...(c.pagada ? GREEN : estado.key === 'vencida' ? [180, 83, 9] : MUTED));
    doc.text(c.pagada && c.fecha_pago ? `Pagada (${fmtDate(c.fecha_pago, { year: false })})` : estado.label, cols[2], y);
    doc.setTextColor(...TEXT).text(money(c.monto), cols[3], y, { align: 'right' });
    doc.setDrawColor(...LINE).line(M, y + 3, W - M, y + 3);
    y += 8;
  }

  // Totales
  y += 4;
  const totalRow = (label, value, color = TEXT, bold = false) => {
    if (y > doc.internal.pageSize.getHeight() - 15) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(bold ? 12 : 10);
    doc.setTextColor(...MUTED).text(label, W / 2, y);
    doc.setTextColor(...color).text(value, W - M, y, { align: 'right' });
    y += 7;
  };
  if (resumen.inicial > 0) totalRow('Pago inicial', money(resumen.inicial), GREEN);
  resumen.adelantos.forEach((a) => totalRow(`Adelanto ${fmtDate(a.fecha, { year: false })}`, money(a.monto), GREEN));
  totalRow('Total', money(resumen.total));
  totalRow(`Pagado (${resumen.pagadas} de ${resumen.cuotas.length})`, money(resumen.cobrado), GREEN);
  totalRow('Saldo pendiente', money(resumen.deuda), [180, 83, 9], true);

  const filename = `estado-${slug(persona.nombre)}-${slug(compra.producto)}.pdf`;
  return { blob: doc.output('blob'), filename };
}

export function descargarBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function mensaje(persona, compra) {
  const r = resumenCompra(compra);
  return `Hola ${persona.nombre}, te envío tu estado de cuenta de ${compra.producto}: ` +
    `${r.pagadas} de ${r.cuotas.length} cuotas pagadas. Saldo pendiente: ${money(r.deuda)}.`;
}

/** Número peruano de 9 dígitos → con código 51. */
function waLink(telefono, texto) {
  let digits = (telefono ?? '').replace(/\D/g, '');
  if (digits.length === 9) digits = `51${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(texto)}`;
}

export async function compartirRecibo({ persona, compra }) {
  const { blob, filename } = await generarRecibo({ persona, compra });
  const texto = mensaje(persona, compra);
  const file = new File([blob], filename, { type: 'application/pdf' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: texto, title: 'Estado de cuenta' });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  descargarBlob(blob, filename);
  window.open(waLink(persona.telefono, texto), '_blank', 'noopener');
  return 'fallback';
}
