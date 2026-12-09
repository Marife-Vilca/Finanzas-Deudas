import { supabase, unwrap, toAppError, AppError } from '../lib/supabase.js';

const ROUTES = { admin: 'admin.html', cliente: 'cliente.html', login: 'index.html' };

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw toAppError(error);
}

export async function signOut() {
  await supabase.auth.signOut();
  window.location.replace(ROUTES.login);
}

export async function cambiarMiPassword(email, actual, nueva) {
  const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: actual });
  if (verifyError) {
    throw /Invalid login credentials/i.test(verifyError.message)
      ? new AppError('La contraseña actual no es correcta.')
      : toAppError(verifyError);
  }
  const { error } = await supabase.auth.updateUser({ password: nueva });
  if (error) throw toAppError(error);
}

export async function getContext() {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;

  const [adminRow, persona] = await Promise.all([
    supabase.from('administradores').select('user_id').eq('user_id', user.id).maybeSingle().then(unwrap),
    supabase.from('personas').select('id, nombre, telefono').eq('user_id', user.id).maybeSingle().then(unwrap),
  ]);
  return { user, isAdmin: Boolean(adminRow), persona };
}

export function homeFor(context) {
  if (!context) return ROUTES.login;
  if (context.isAdmin) return ROUTES.admin;
  if (context.persona) return ROUTES.cliente;
  return null;
}

export async function requireRole(role) {
  const context = await getContext();
  const home = homeFor(context);
  const expected = ROUTES[role];
  if (home !== expected) {
    if (!home) await supabase.auth.signOut();
    window.location.replace(home ?? ROUTES.login);
    return new Promise(() => {});
  }
  return context;
}

supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT' && !location.pathname.endsWith(ROUTES.login) && !location.pathname.endsWith('/')) {
    window.location.replace(ROUTES.login);
  }
});
