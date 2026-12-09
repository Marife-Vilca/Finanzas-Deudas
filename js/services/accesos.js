import { supabase, AppError, toAppError } from '../lib/supabase.js';

const FUNCTION_NAME = 'gestionar-acceso';

async function invocar(body) {
  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, { body });
  if (!error) return data;

  const message = await error.context?.json?.().then((r) => r?.error).catch(() => null);
  throw message ? new AppError(message) : toAppError(error);
}

export function crearAcceso(personaId, email, password) {
  return invocar({ accion: 'crear', persona_id: personaId, email, password });
}

export function cambiarPassword(personaId, password) {
  return invocar({ accion: 'cambiar_password', persona_id: personaId, password });
}
