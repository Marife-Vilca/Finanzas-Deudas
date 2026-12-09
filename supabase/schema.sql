
-- ---------------------------------------------------------------------
-- 1. TABLAS
-- ---------------------------------------------------------------------
create table if not exists public.administradores (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now()
);

create table if not exists public.personas (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null check (length(trim(nombre)) between 1 and 80),
  telefono  text check (telefono is null or telefono ~ '^[0-9+ ]{6,20}$'),
  email     text,
  user_id   uuid unique references auth.users (id) on delete set null,
  creado_en timestamptz not null default now()
);

create table if not exists public.compras (
  id            uuid primary key default gen_random_uuid(),
  persona_id    uuid not null references public.personas (id) on delete cascade,
  producto      text not null check (length(trim(producto)) between 1 and 120),
  tienda        text not null check (length(trim(tienda)) between 1 and 60),
  precio        numeric(12,2) not null check (precio > 0),
  num_cuotas    int not null check (num_cuotas between 1 and 60),
  monto_cuota   numeric(12,2) not null check (monto_cuota > 0),
  fecha_compra  date not null default current_date,
  primera_cuota date not null,
  nota          text,
  creado_en     timestamptz not null default now()
);

-- Migración desde la versión anterior (no hace nada en instalaciones nuevas)
alter table public.compras add column if not exists inicial numeric(12,2) not null default 0;
alter table public.compras add column if not exists tasa numeric(14,8) not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'compras_inicial_valido') then
    alter table public.compras add constraint compras_inicial_valido check (inicial >= 0 and inicial < precio);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'compras_tasa_valida') then
    alter table public.compras add constraint compras_tasa_valida check (tasa > -1);
  end if;
end $$;

create table if not exists public.cuotas (
  id         uuid primary key default gen_random_uuid(),
  compra_id  uuid not null references public.compras (id) on delete cascade,
  numero     int not null check (numero >= 1),
  monto      numeric(12,2) not null check (monto > 0),
  vence      date not null,
  pagada     boolean not null default false,
  fecha_pago date,
  unique (compra_id, numero),
  check ((pagada and fecha_pago is not null) or (not pagada and fecha_pago is null))
);

-- Adelantos: pagos extra que reducen el capital pendiente de una compra.
-- cuotas_previas guarda cómo estaban las cuotas pendientes para poder deshacerlo.
create table if not exists public.adelantos (
  id             uuid primary key default gen_random_uuid(),
  compra_id      uuid not null references public.compras (id) on delete cascade,
  monto          numeric(12,2) not null check (monto > 0),
  fecha          date not null default current_date,
  modo           text not null check (modo in ('reducir_monto', 'reducir_plazo')),
  ahorro         numeric(12,2) not null default 0 check (ahorro >= 0),
  nota           text check (nota is null or length(nota) <= 200),
  cuotas_previas jsonb not null default '[]'::jsonb,
  creado_en      timestamptz not null default now()
);

create table if not exists public.movimientos_libreta (
  id         uuid primary key default gen_random_uuid(),
  persona_id uuid not null references public.personas (id) on delete cascade,
  tipo       text not null check (tipo in ('prestamo', 'pago')),
  monto      numeric(12,2) not null check (monto > 0),
  fecha      date not null default current_date,
  nota       text check (nota is null or length(nota) <= 200),
  creado_en  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. ÍNDICES
-- ---------------------------------------------------------------------
create index if not exists idx_compras_persona     on public.compras (persona_id);
create index if not exists idx_cuotas_compra       on public.cuotas (compra_id);
create index if not exists idx_cuotas_pendientes   on public.cuotas (vence) where not pagada;
create index if not exists idx_adelantos_compra    on public.adelantos (compra_id, creado_en);
create index if not exists idx_libreta_persona_fec on public.movimientos_libreta (persona_id, fecha);

-- ---------------------------------------------------------------------
-- 3. FUNCIONES DE APOYO PARA RLS
-- ---------------------------------------------------------------------
create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.administradores where user_id = auth.uid());
$$;

create or replace function public.mi_persona_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from public.personas where user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- 4. TRIGGERS DE COMPRAS
-- tasa = recargo real sobre lo financiado (precio - inicial). Se usa para
-- recalcular las cuotas cuando hay un adelanto.
-- ---------------------------------------------------------------------
create or replace function public.calcular_tasa()
returns trigger
language plpgsql
as $$
begin
  if new.inicial >= new.precio then
    raise exception 'El pago inicial debe ser menor al precio.';
  end if;
  new.tasa := round((new.num_cuotas * new.monto_cuota - (new.precio - new.inicial)) / (new.precio - new.inicial), 8);
  return new;
end;
$$;

drop trigger if exists trg_calcular_tasa on public.compras;
create trigger trg_calcular_tasa
before insert on public.compras
for each row execute function public.calcular_tasa();

create or replace function public.generar_cuotas()
returns trigger
language plpgsql
as $$
begin
  insert into public.cuotas (compra_id, numero, monto, vence)
  select new.id, n, new.monto_cuota, (new.primera_cuota + make_interval(months => n - 1))::date
  from generate_series(1, new.num_cuotas) as n;
  return new;
end;
$$;

drop trigger if exists trg_generar_cuotas on public.compras;
create trigger trg_generar_cuotas
after insert on public.compras
for each row execute function public.generar_cuotas();

-- Recalcula la tasa de compras existentes (migración)
update public.compras
set tasa = round((num_cuotas * monto_cuota - (precio - inicial)) / (precio - inicial), 8)
where tasa = 0;

-- ---------------------------------------------------------------------
-- 5. ADELANTOS
-- El adelanto paga capital. Las cuotas que faltan se recalculan con la
-- misma tasa sobre el capital que queda, así la ganancia baja igual que
-- en un banco o tienda cuando se paga antes.
-- ---------------------------------------------------------------------
create or replace function public.registrar_adelanto(
  p_compra_id uuid,
  p_monto     numeric,
  p_fecha     date,
  p_modo      text,
  p_nota      text default null
)
returns public.adelantos
language plpgsql
set search_path = public
as $$
declare
  v_compra        public.compras;
  v_pendientes    int;
  v_saldo         numeric;
  v_cuota_ref     numeric;
  v_previas       jsonb;
  v_capital       numeric;
  v_nuevo_total   numeric;
  v_monto_cuota   numeric;
  v_quedan        int;
  v_indice        int := 0;
  v_cuota         record;
  v_adelanto      public.adelantos;
begin
  if not public.es_admin() then
    raise exception 'Solo la administradora puede registrar adelantos.' using errcode = '42501';
  end if;
  if p_modo not in ('reducir_monto', 'reducir_plazo') then
    raise exception 'Elige cómo aplicar el adelanto.';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El adelanto debe ser mayor a cero.';
  end if;

  select * into v_compra from public.compras where id = p_compra_id for update;
  if not found then
    raise exception 'La compra no existe.';
  end if;

  select count(*), coalesce(sum(monto), 0), coalesce(max(monto), 0),
         coalesce(jsonb_agg(to_jsonb(c) order by c.numero), '[]'::jsonb)
    into v_pendientes, v_saldo, v_cuota_ref, v_previas
  from public.cuotas c
  where c.compra_id = p_compra_id and not c.pagada;

  if v_pendientes = 0 then
    raise exception 'Esta compra ya no tiene cuotas pendientes.';
  end if;

  v_capital := round(v_saldo / (1 + v_compra.tasa), 2);
  if p_monto > v_capital then
    raise exception 'El adelanto no puede ser mayor a S/ % (lo que falta para cancelar todo).', to_char(v_capital, 'FM999999990.00');
  end if;

  v_nuevo_total := round((v_capital - p_monto) * (1 + v_compra.tasa), 2);

  if v_nuevo_total <= 0 then
    delete from public.cuotas where compra_id = p_compra_id and not pagada;
  elsif p_modo = 'reducir_monto' then
    v_monto_cuota := round(v_nuevo_total / v_pendientes, 2);
    if v_monto_cuota <= 0 then
      raise exception 'El saldo que queda es muy pequeño; usa "Terminar antes".';
    end if;
    for v_cuota in
      select id from public.cuotas where compra_id = p_compra_id and not pagada order by numero
    loop
      v_indice := v_indice + 1;
      update public.cuotas
      set monto = case when v_indice = v_pendientes
                       then v_nuevo_total - v_monto_cuota * (v_pendientes - 1)
                       else v_monto_cuota end
      where id = v_cuota.id;
    end loop;
  else
    v_quedan := ceil(v_nuevo_total / v_cuota_ref);
    for v_cuota in
      select id from public.cuotas where compra_id = p_compra_id and not pagada order by numero
    loop
      v_indice := v_indice + 1;
      if v_indice < v_quedan then
        update public.cuotas set monto = v_cuota_ref where id = v_cuota.id;
      elsif v_indice = v_quedan then
        update public.cuotas set monto = v_nuevo_total - v_cuota_ref * (v_quedan - 1) where id = v_cuota.id;
      else
        delete from public.cuotas where id = v_cuota.id;
      end if;
    end loop;
  end if;

  insert into public.adelantos (compra_id, monto, fecha, modo, ahorro, nota, cuotas_previas)
  values (p_compra_id, p_monto, coalesce(p_fecha, current_date), p_modo,
          greatest(v_saldo - p_monto - greatest(v_nuevo_total, 0), 0),
          nullif(trim(p_nota), ''), v_previas)
  returning * into v_adelanto;

  return v_adelanto;
end;
$$;

-- Deshace el último adelanto de una compra y restaura sus cuotas pendientes.
create or replace function public.deshacer_adelanto(p_adelanto_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_adelanto public.adelantos;
begin
  if not public.es_admin() then
    raise exception 'Solo la administradora puede deshacer adelantos.' using errcode = '42501';
  end if;

  select * into v_adelanto from public.adelantos where id = p_adelanto_id for update;
  if not found then
    raise exception 'El adelanto no existe.';
  end if;

  perform 1 from public.compras where id = v_adelanto.compra_id for update;

  if exists (select 1 from public.adelantos
             where compra_id = v_adelanto.compra_id and creado_en > v_adelanto.creado_en) then
    raise exception 'Solo puedes deshacer el último adelanto de esta compra.';
  end if;

  if exists (select 1
             from public.cuotas c
             join jsonb_populate_recordset(null::public.cuotas, v_adelanto.cuotas_previas) p on p.id = c.id
             where c.pagada) then
    raise exception 'Después del adelanto marcaste cuotas como pagadas. Desmárcalas primero.';
  end if;

  delete from public.cuotas where compra_id = v_adelanto.compra_id and not pagada;

  insert into public.cuotas (id, compra_id, numero, monto, vence, pagada, fecha_pago)
  select id, compra_id, numero, monto, vence, false, null
  from jsonb_populate_recordset(null::public.cuotas, v_adelanto.cuotas_previas);

  delete from public.adelantos where id = p_adelanto_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. VISTA DE RESUMEN POR PERSONA (respeta RLS con security_invoker)
-- total a cobrar = inicial + cuotas + adelantos ; ganancia = total - precio
-- ---------------------------------------------------------------------
drop view if exists public.v_resumen_personas;

alter table public.compras drop column if exists ganancia;
alter table public.compras drop column if exists total;

create view public.v_resumen_personas
with (security_invoker = true) as
with compras_tot as (
  select persona_id, sum(precio) as precio, sum(inicial) as inicial
  from public.compras group by persona_id
),
cuotas_tot as (
  select co.persona_id,
         count(*)                                              as cuotas_total,
         count(*) filter (where cu.pagada)                     as cuotas_pagadas,
         coalesce(sum(cu.monto), 0)                            as monto_cuotas,
         coalesce(sum(cu.monto) filter (where cu.pagada), 0)   as pagado_cuotas
  from public.cuotas cu
  join public.compras co on co.id = cu.compra_id
  group by co.persona_id
),
adelantos_tot as (
  select co.persona_id, sum(a.monto) as adelantos
  from public.adelantos a
  join public.compras co on co.id = a.compra_id
  group by co.persona_id
),
libreta_tot as (
  select persona_id,
         coalesce(sum(monto) filter (where tipo = 'prestamo'), 0) as prestado,
         coalesce(sum(monto) filter (where tipo = 'pago'), 0)     as pagado,
         max(fecha)                                               as ultimo_movimiento
  from public.movimientos_libreta group by persona_id
),
base as (
  select
    p.id, p.nombre, p.telefono, p.email,
    p.user_id is not null                  as tiene_acceso,
    coalesce(c.precio, 0)                  as precio,
    coalesce(c.inicial, 0)                 as inicial,
    coalesce(a.adelantos, 0)               as adelantos,
    coalesce(q.monto_cuotas, 0)            as monto_cuotas,
    coalesce(q.pagado_cuotas, 0)           as pagado_cuotas,
    coalesce(q.cuotas_total, 0)            as cuotas_total,
    coalesce(q.cuotas_pagadas, 0)          as cuotas_pagadas,
    coalesce(l.prestado, 0)                as prestado_libreta,
    coalesce(l.pagado, 0)                  as pagado_libreta,
    l.ultimo_movimiento
  from public.personas p
  left join compras_tot   c on c.persona_id = p.id
  left join cuotas_tot    q on q.persona_id = p.id
  left join adelantos_tot a on a.persona_id = p.id
  left join libreta_tot   l on l.persona_id = p.id
)
select
  id, nombre, telefono, email, tiene_acceso,
  inicial + monto_cuotas + adelantos                         as total_cobrar,
  case when precio > 0 then inicial + monto_cuotas + adelantos - precio else 0 end as ganancia,
  cuotas_total,
  cuotas_pagadas,
  inicial + pagado_cuotas + adelantos                        as cobrado,
  monto_cuotas - pagado_cuotas                               as deuda_cuotas,
  prestado_libreta,
  pagado_libreta,
  prestado_libreta - pagado_libreta                          as saldo_libreta,
  ultimo_movimiento
from base;

-- ---------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY
-- Admin: todo. Familiar: solo leer lo suyo. Nadie más: nada.
-- ---------------------------------------------------------------------
alter table public.administradores     enable row level security;
alter table public.personas            enable row level security;
alter table public.compras             enable row level security;
alter table public.cuotas              enable row level security;
alter table public.adelantos           enable row level security;
alter table public.movimientos_libreta enable row level security;

drop policy if exists adm_select on public.administradores;
create policy adm_select on public.administradores
  for select to authenticated using (user_id = auth.uid());

drop policy if exists per_select on public.personas;
create policy per_select on public.personas
  for select to authenticated using (public.es_admin() or user_id = auth.uid());
drop policy if exists per_write on public.personas;
create policy per_write on public.personas
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists com_select on public.compras;
create policy com_select on public.compras
  for select to authenticated using (public.es_admin() or persona_id = public.mi_persona_id());
drop policy if exists com_write on public.compras;
create policy com_write on public.compras
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists cuo_select on public.cuotas;
create policy cuo_select on public.cuotas
  for select to authenticated using (
    public.es_admin()
    or exists (select 1 from public.compras c
               where c.id = cuotas.compra_id and c.persona_id = public.mi_persona_id())
  );
drop policy if exists cuo_write on public.cuotas;
create policy cuo_write on public.cuotas
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists ade_select on public.adelantos;
create policy ade_select on public.adelantos
  for select to authenticated using (
    public.es_admin()
    or exists (select 1 from public.compras c
               where c.id = adelantos.compra_id and c.persona_id = public.mi_persona_id())
  );
drop policy if exists ade_write on public.adelantos;
create policy ade_write on public.adelantos
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists lib_select on public.movimientos_libreta;
create policy lib_select on public.movimientos_libreta
  for select to authenticated using (public.es_admin() or persona_id = public.mi_persona_id());
drop policy if exists lib_write on public.movimientos_libreta;
create policy lib_write on public.movimientos_libreta
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

revoke all on public.administradores, public.personas, public.compras, public.cuotas,
              public.adelantos, public.movimientos_libreta, public.v_resumen_personas from anon;
grant select on public.administradores to authenticated;
grant select, insert, update, delete on public.personas, public.compras, public.cuotas,
              public.adelantos, public.movimientos_libreta to authenticated;
grant select on public.v_resumen_personas to authenticated;

revoke execute on function public.registrar_adelanto(uuid, numeric, date, text, text) from public, anon;
revoke execute on function public.deshacer_adelanto(uuid) from public, anon;
grant execute on function public.registrar_adelanto(uuid, numeric, date, text, text) to authenticated;
grant execute on function public.deshacer_adelanto(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 8. CONVERTIR A UNA USUARIA EN ADMINISTRADORA (ejecutar aparte)
--
-- insert into public.administradores (user_id)
-- select id from auth.users where email = 'correo@gmail.com'
-- on conflict do nothing;
--
-- update auth.users
-- set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"nombre": "Mamá"}'
-- where email = 'correo@gmail.com';
-- ---------------------------------------------------------------------
