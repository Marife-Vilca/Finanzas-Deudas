import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function keyFromJson(variable: string): string | undefined {
  const raw = Deno.env.get(variable);
  if (!raw) return undefined;
  try {
    const keys = JSON.parse(raw) as Record<string, string>;
    return keys.default ?? Object.values(keys)[0];
  } catch {
    return undefined;
  }
}

function resolveKeys() {
  const url = Deno.env.get("SUPABASE_URL");
  const publicKey = keyFromJson("SUPABASE_PUBLISHABLE_KEYS") ?? Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey = keyFromJson("SUPABASE_SECRET_KEYS") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publicKey || !secretKey) {
    throw new HttpError(500, "La función no encuentra las claves del proyecto. Revisa Edge Functions > Secrets.");
  }
  return { url, publicKey, secretKey };
}

function validarPassword(password: unknown): string {
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    throw new HttpError(400, `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
  }
  return password;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const { url, publicKey, secretKey } = resolveKeys();
    const authHeader = req.headers.get("Authorization") ?? "";

    const asCaller = createClient(url, publicKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });

    const { data: userData, error: userError } = await asCaller.auth.getUser(authHeader.replace(/^Bearer\s+/i, ""));
    if (userError || !userData.user) throw new HttpError(401, "Sesión no válida. Vuelve a iniciar sesión.");

    const { data: esAdmin, error: adminError } = await asCaller.rpc("es_admin");
    if (adminError) {
      console.error("es_admin", adminError);
      throw new HttpError(500, "No se pudo verificar el rol de administradora.");
    }
    if (!esAdmin) throw new HttpError(403, "Solo la administradora puede gestionar accesos.");

    const authAdmin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;

    const body = await req.json().catch(() => ({}));
    const { accion, persona_id: personaId } = body ?? {};
    if (typeof personaId !== "string") throw new HttpError(400, "Falta la persona.");

    const { data: persona, error: personaError } = await asCaller
      .from("personas")
      .select("id, nombre, user_id")
      .eq("id", personaId)
      .maybeSingle();
    if (personaError) {
      console.error("personas", personaError);
      throw new HttpError(500, `No se pudo leer la persona: ${personaError.message}`);
    }
    if (!persona) throw new HttpError(404, "La persona no existe.");

    if (accion === "crear") {
      if (persona.user_id) throw new HttpError(409, "Esta persona ya tiene acceso.");
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!EMAIL_REGEX.test(email)) throw new HttpError(400, "Correo no válido.");
      const password = validarPassword(body.password);

      const { data: created, error: createError } = await authAdmin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { nombre: persona.nombre },
      });
      if (createError || !created.user) {
        console.error("createUser", createError);
        const yaExiste = /already|registered|exists/i.test(createError?.message ?? "");
        throw new HttpError(400, yaExiste ? "Ese correo ya está registrado." : `No se pudo crear el usuario: ${createError?.message ?? "sin detalle"}`);
      }

      const { error: linkError } = await asCaller
        .from("personas")
        .update({ user_id: created.user.id, email })
        .eq("id", personaId);
      if (linkError) {
        console.error("link", linkError);
        await authAdmin.deleteUser(created.user.id);
        throw new HttpError(500, `No se pudo vincular el usuario: ${linkError.message}`);
      }
      return json({ ok: true, email });
    }

    if (accion === "cambiar_password") {
      if (!persona.user_id) throw new HttpError(409, "Esta persona aún no tiene acceso.");
      const password = validarPassword(body.password);
      const { error } = await authAdmin.updateUserById(persona.user_id, { password });
      if (error) {
        console.error("updateUser", error);
        throw new HttpError(400, `No se pudo cambiar la contraseña: ${error.message}`);
      }
      return json({ ok: true });
    }

    throw new HttpError(400, "Acción no reconocida.");
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof HttpError ? err.message : "Error inesperado.";
    if (!(err instanceof HttpError)) console.error(err);
    return json({ error: message }, status);
  }
});
