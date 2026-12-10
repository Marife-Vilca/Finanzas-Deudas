export function waLink(telefono, texto) {
  let digits = (telefono ?? '').replace(/\D/g, '');
  if (digits.length === 9) digits = `51${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(texto)}`;
}
