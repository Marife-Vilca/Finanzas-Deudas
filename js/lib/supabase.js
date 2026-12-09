import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

const FRIENDLY_ERRORS = [
  [/Invalid login credentials/i, 'Correo o contraseña incorrectos.'],
  [/Email not confirmed/i, 'Este correo aún no está confirmado.'],
  [/should be different/i, 'La nueva contraseña debe ser distinta a la actual.'],
  [/Password should be at least|weak password/i, 'La contraseña es muy corta o muy simple.'],
  [/reauthentication/i, 'Por seguridad vuelve a iniciar sesión e inténtalo otra vez.'],
  [/rate limit|too many requests/i, 'Demasiados intentos. Espera un minuto e inténtalo otra vez.'],
  [/row-level security|permission denied/i, 'No tienes permiso para hacer esto.'],
  [/violates check constraint/i, 'Algún dato no es válido. Revisa los montos y textos.'],
  [/Failed to fetch|NetworkError/i, 'Sin conexión. Revisa tu internet e inténtalo otra vez.'],
];

export class AppError extends Error {}

export function toAppError(error) {
  if (error instanceof AppError) return error;
  if (error?.code === 'P0001' && error.message) return new AppError(error.message);
  const raw = error?.message ?? String(error);
  const match = FRIENDLY_ERRORS.find(([pattern]) => pattern.test(raw));
  console.error(error);
  return new AppError(match ? match[1] : 'Ocurrió un error. Inténtalo de nuevo.');
}

export function unwrap({ data, error }) {
  if (error) throw toAppError(error);
  return data;
}
