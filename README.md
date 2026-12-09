# Mis Cuotas · Finanzas-Deudas

App web para llevar el control de:

- **Compras en cuotas** hechas con la tarjeta de la administradora (Falabella, Tottus, Makro…): cuota sugerida, cuota cobrada, ganancia y check de cada cuota pagada.
- **Libreta de préstamos** sin cuotas: lo que se presta y cada pago, con fecha y saldo.
- **Acceso para cada familiar** (solo login, sin registro) para ver cuánto debe y qué cuotas ya pagó.
- **Recibos en PDF** para descargar o compartir por WhatsApp.

**Stack:** HTML + CSS + JavaScript (módulos ES, sin compilar) · Supabase (PostgreSQL, Auth, RLS, Edge Function) · GitHub Pages.

---

## Estructura

```
Finanzas-Deudas/
├── index.html              Login
├── admin.html              Panel de la administradora (router por #hash)
├── cliente.html            Vista del familiar (solo lectura)
├── css/
│   ├── tokens.css          Variables: colores, tipografía, espaciado, radios, sombras
│   ├── base.css            Reset y estilos globales
│   ├── layout.css          Sidebar, páginas, grillas, responsive
│   └── components.css      Botones, tarjetas, ticket, tablas, modal, toast…
├── js/
│   ├── config.js           URL y anon key de Supabase + ajustes
│   ├── admin.js · cliente.js · login.js   Puntos de entrada
│   ├── lib/                supabase, formato, DOM seguro (anti-XSS), cálculos, storage
│   ├── services/           Acceso a datos: auth, personas, compras, libreta, accesos
│   ├── components/         UI reutilizable: sidebar, ticket, anillo, modal, toast
│   ├── pages/admin/        inicio, personas, persona, nueva-compra, libreta
│   └── pdf/recibo.js       PDF del estado de cuenta + compartir por WhatsApp
└── supabase/
    ├── schema.sql                          Tablas, trigger, vista, índices y RLS
    └── functions/gestionar-acceso/index.ts Crear usuarios y cambiar contraseñas
```

## Puesta en marcha

### 1. Crear el proyecto en Supabase

1. Entra a <https://supabase.com>, crea una cuenta y un proyecto nuevo (región: São Paulo es la más cercana a Perú).
2. **SQL Editor → New query**: pega todo `supabase/schema.sql` y presiona **Run**.
3. **Authentication → Sign In / Providers → Email**: desactiva **Allow new users to sign up**. Así nadie puede registrarse solo; únicamente la administradora crea usuarios.

### 2. Crear a la administradora

1. **Authentication → Users → Add user → Create new user**: correo y contraseña de tu mamá, con **Auto Confirm User** marcado.
2. En **SQL Editor** ejecuta (cambia el correo):

```sql
insert into public.administradores (user_id)
select id from auth.users where email = 'correo-de-mama@gmail.com'
on conflict do nothing;

update auth.users
set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"nombre": "Mamá"}'
where email = 'correo-de-mama@gmail.com';
```

### 3. Subir la Edge Function (para crear accesos desde la app)

**Opción A, desde el navegador:** **Edge Functions → Deploy a new function → Via Editor**, nombre `gestionar-acceso`, pega `supabase/functions/gestionar-acceso/index.ts` y despliega.

**Opción B, con la CLI:**

```bash
npx supabase login
npx supabase link --project-ref TU-PROJECT-REF
npx supabase functions deploy gestionar-acceso
```

No necesita configurar secretos: `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` ya existen dentro de Supabase.

### 4. Conectar la página

En **Project Settings → API** copia **Project URL** y la clave **anon public** y pégalas en `js/config.js`:

```js
export const SUPABASE_URL = 'https://abcdxyz.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOi...';
```

> La anon key es pública por diseño. Lo que protege los datos son las políticas RLS: cada familiar solo puede **leer** lo suyo y solo la administradora puede escribir. **Nunca** pongas la `service_role` key en el frontend.

### 5. Probar en tu computadora

Los módulos ES no funcionan abriendo el archivo con doble clic (`file://`). Usa un servidor local:

- VS Code → extensión **Live Server** → clic derecho en `index.html` → *Open with Live Server*, o
- `npx serve .`

### 6. Publicar en GitHub Pages

1. Sube la carpeta al repositorio (GitHub Desktop: *Commit to main* → *Push origin*).
2. En GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`** → Save.
3. En 1–2 minutos queda en `https://TU-USUARIO.github.io/Finanzas-Deudas/`.
4. En Supabase, **Authentication → URL Configuration → Site URL**: pon esa misma dirección.

## Uso diario

| Quién | Qué hace |
|---|---|
| Administradora | **Personas → Nueva persona** → **Dar acceso** (correo + contraseña) → se los pasa al familiar. |
| Administradora | **Nueva compra**: precio, cuotas → ve la cuota sugerida → escribe la que cobra → ve la ganancia → guarda. Las cuotas se generan solas. |
| Administradora | Marca con ✓ cada cuota pagada (en Inicio o en la ficha de la persona). |
| Administradora | **Libreta de préstamos**: “Le prestaste” / “Te pagó”, con monto, fecha y nota. |
| Familiar | Entra con su correo y contraseña y ve lo que debe, su próxima cuota y sus préstamos. No puede cambiar nada. |

## Reglas de cálculo

- **Formas de pago al registrar una compra:** todo en cuotas, o un **pago inicial en efectivo** más cuotas. La cuota sugerida se calcula sobre lo que queda (precio − inicial).
- **Adelantos:** en cada compra, botón **Registrar adelanto**. El adelanto paga capital y las cuotas pendientes se recalculan con la misma tasa de la compra, así que la ganancia baja (como en un banco o tienda). Se elige cada vez entre **bajar el monto de las cuotas** o **terminar antes**. El último adelanto se puede deshacer.
- **Cancelar todo:** el modal de adelanto muestra cuánto falta para cancelar la compra hoy.

- **Cuota sugerida** = precio × (1 + recargo %) ÷ n.º de cuotas, redondeada al sol. El recargo se cambia en el mismo formulario y se recuerda en ese dispositivo.
- **Total a cobrar** = inicial + cuotas + adelantos.
- **Ganancia** = total a cobrar − precio.
- **Saldo de libreta** = préstamos − pagos (se calcula, no se guarda, así nunca se desfasa).

## Notas

- Plan gratuito de Supabase: si el proyecto pasa una semana sin uso se pausa. Se reactiva desde el panel con **Restore project**; los datos no se pierden.
- Si se elimina una persona, se borran también sus compras, cuotas y movimientos. Su usuario de acceso queda sin permisos (puedes borrarlo en **Authentication → Users**).
