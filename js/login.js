import { qs, formValues } from './lib/dom.js';
import { signIn, getContext, homeFor } from './services/auth.js';
import { supabase } from './lib/supabase.js';

const form = qs('#login-form');
const errorEl = qs('#login-error');
const submitBtn = qs('#login-submit');

async function redirectIfLogged() {
  try {
    const home = homeFor(await getContext());
    if (home && home !== 'index.html') window.location.replace(home);
  } catch {
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorEl.textContent = '';
  if (!form.reportValidity()) return;

  const { email, password } = formValues(form);
  submitBtn.disabled = true;
  submitBtn.textContent = 'Ingresando…';
  try {
    await signIn(email.toLowerCase(), password);
    const home = homeFor(await getContext());
    if (!home) {
      await supabase.auth.signOut();
      throw new Error('Tu usuario aún no tiene acceso configurado. Habla con la administradora.');
    }
    window.location.replace(home);
  } catch (error) {
    errorEl.textContent = error.message;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Ingresar';
  }
});

redirectIfLogged();
