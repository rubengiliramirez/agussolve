-- ============================================================================
-- AgusSolve — Migración 004: seguridad, roles y antispam
--
-- Ejecutar DESPUÉS de las tres anteriores, en una consulta nueva.
-- Es idempotente: se puede lanzar varias veces.
--
-- Qué arregla:
--   1. Hasta ahora bastaba con tener CUALQUIER cuenta en Supabase Auth para
--      leer y escribir todo el CRM. Ahora hace falta un perfil ACTIVO, y las
--      cuentas nuevas nacen desactivadas hasta que un admin las aprueba.
--   2. Un comercial podía ascenderse a admin editando su propio perfil.
--   3. Los roles existían pero no se usaban: ahora catálogo, plantillas y
--      reglas de automatización solo los cambia un admin.
--   4. Las vistas de informes se saltaban RLS (se ejecutaban como su dueño).
--   5. La landing aceptaba envíos ilimitados y podía rellenar columnas
--      internas (valor, asignado, probabilidad…) mandando un JSON a mano.
--   6. Los leads de la web no disparaban el email de bienvenida: ahora la
--      base de datos avisa al CRM con pg_net y el CRM ejecuta la regla.
--
-- DESPUÉS DE EJECUTARLA:
--   a) Hazte admin (cambia el email por el tuyo):
--        update public.perfiles set rol = 'admin', activo = true
--        where email = 'tu-email@ejemplo.com';
--   b) Copia el secreto que muestra la última consulta de este archivo y
--      pégalo en Vercel (proyecto CRM) como variable WEBHOOK_SECRET.
-- ============================================================================

create extension if not exists pg_net with schema extensions;

-- ============================================================================
-- 0. ESQUEMA PRIVADO
-- PostgREST solo expone el esquema `public`, así que nada de lo que hay aquí
-- se puede llamar desde el navegador. Guarda ajustes y funciones internas.
-- ============================================================================
create schema if not exists privado;
revoke all on schema privado from public;
-- anon necesita USAR el esquema para que sus triggers puedan llamar a las
-- funciones de abajo; no puede leer la tabla de ajustes (no tiene permiso).
grant usage on schema privado to anon, authenticated;

create table if not exists privado.ajustes (
  clave text primary key,
  valor text not null
);
revoke all on privado.ajustes from public, anon, authenticated;

-- URL del CRM a la que la base de datos avisa cuando entra un lead web.
insert into privado.ajustes (clave, valor)
values ('crm_url', 'https://agussolve-crm.vercel.app')
on conflict (clave) do nothing;

-- Secreto compartido con el CRM (variable WEBHOOK_SECRET en Vercel).
insert into privado.ajustes (clave, valor)
values ('webhook_secreto', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (clave) do nothing;

-- ============================================================================
-- 1. PERFILES: activación y roles
-- ============================================================================

-- Las cuentas nuevas nacen DESACTIVADAS. Aunque alguien consiga registrarse
-- (por ejemplo, si se olvida desactivar el registro público en Supabase), no
-- ve ni un dato hasta que un admin le da acceso. Las existentes no cambian.
alter table public.perfiles alter column activo set default false;

create or replace function public.es_miembro_activo()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfiles where id = auth.uid() and activo
  );
$$;

create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfiles where id = auth.uid() and activo and rol = 'admin'
  );
$$;

revoke execute on function public.es_miembro_activo() from public, anon;
revoke execute on function public.es_admin() from public, anon;
grant execute on function public.es_miembro_activo() to authenticated;
grant execute on function public.es_admin() to authenticated;

-- Nadie cambia su propio rol, su estado ni su email. Solo un admin.
-- (auth.uid() es null en el SQL Editor: ahí sí se permite, es el dueño.)
create or replace function public.proteger_perfil()
returns trigger language plpgsql as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.id is distinct from old.id or new.email is distinct from old.email then
    raise exception 'El id y el email de un perfil no se pueden cambiar desde el CRM.'
      using errcode = '42501';
  end if;

  if (new.rol is distinct from old.rol or new.activo is distinct from old.activo) then
    if not public.es_admin() then
      raise exception 'Solo un administrador puede cambiar roles o dar acceso.'
        using errcode = '42501';
    end if;
    if old.id = auth.uid() then
      raise exception 'No puedes quitarte a ti mismo el acceso ni el rol de administrador.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_proteger_perfil on public.perfiles;
create trigger trg_proteger_perfil
  before update on public.perfiles
  for each row execute function public.proteger_perfil();

-- ============================================================================
-- 2. OPORTUNIDADES: columna de origen
-- ============================================================================
alter table public.oportunidades
  add column if not exists origen text not null default 'crm';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'oportunidades_origen_check') then
    alter table public.oportunidades
      add constraint oportunidades_origen_check check (origen in ('web', 'crm'));
  end if;
end$$;

-- Las que ya existían y entraron por el formulario, marcadas como web.
update public.oportunidades o
set origen = 'web'
where o.origen = 'crm'
  and exists (
    select 1 from public.interacciones i
    where i.oportunidad_id = o.id and i.tipo = 'formulario_web'
  );

create index if not exists oportunidades_fecha_idx
  on public.oportunidades (fecha_creacion desc);

-- ============================================================================
-- 3. ANTISPAM Y SANEADO DE LOS ENVÍOS DE LA LANDING
-- ============================================================================

-- Límite de frecuencia. security definer porque anon no puede leer la tabla.
create or replace function privado.comprobar_limite_leads(p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_mismo_email integer;
  v_ultimo_minuto integer;
begin
  select count(*) into v_mismo_email
  from public.oportunidades
  where lower(email) = lower(trim(p_email))
    and fecha_creacion > now() - interval '10 minutes';

  if v_mismo_email >= 2 then
    raise exception 'limite_por_email'
      using errcode = 'P0001',
            hint = 'Ya hemos recibido varias solicitudes con este email. Espera unos minutos.';
  end if;

  select count(*) into v_ultimo_minuto
  from public.oportunidades
  where origen = 'web'
    and fecha_creacion > now() - interval '1 minute';

  if v_ultimo_minuto >= 10 then
    raise exception 'limite_global'
      using errcode = 'P0001',
            hint = 'Estamos recibiendo muchas solicitudes. Inténtalo en un minuto.';
  end if;
end;
$$;

revoke all on function privado.comprobar_limite_leads(text) from public;
grant execute on function privado.comprobar_limite_leads(text) to anon;

-- Se ejecuta como quien inserta (security invoker), así `current_user` dice
-- la verdad: 'anon' cuando viene de la landing, 'authenticated' desde el CRM.
-- El nombre empieza por "trg_0" para correr ANTES que trg_normalizar_lead
-- (los triggers BEFORE se ejecutan por orden alfabético).
create or replace function public.filtrar_lead_anonimo()
returns trigger language plpgsql as $$
begin
  if current_user <> 'anon' then
    return new;
  end if;

  perform privado.comprobar_limite_leads(new.email);

  -- La landing solo aporta los 5 campos del formulario. Cualquier otra
  -- columna que llegue en el JSON se ignora: la decide el equipo.
  new.id                    := gen_random_uuid();
  new.estado                := 'nuevo_lead';
  new.origen                := 'web';
  new.titulo                := null;
  new.empresa_id            := null;
  new.contacto_id           := null;
  new.asignado_a            := null;
  new.valor_estimado        := 0;
  new.probabilidad          := 10;
  new.prioridad             := 'media';
  new.fecha_cierre_prevista := null;
  new.fecha_cierre_real     := null;
  new.motivo_perdida        := null;
  new.fecha_creacion        := now();
  new.fecha_actualizacion   := now();
  new.email                 := lower(trim(new.email));
  return new;
end;
$$;

drop trigger if exists trg_0_filtrar_lead_anonimo on public.oportunidades;
create trigger trg_0_filtrar_lead_anonimo
  before insert on public.oportunidades
  for each row execute function public.filtrar_lead_anonimo();

-- ============================================================================
-- 4. AVISO AL CRM CUANDO ENTRA UN LEAD WEB (email de bienvenida)
--
-- pg_net encola la petición y la envía DESPUÉS del commit, así que nunca
-- ralentiza ni bloquea el formulario. Si algo falla, el lead se guarda igual.
-- ============================================================================
create or replace function privado.avisar_crm_lead(p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url     text;
  v_secreto text;
begin
  select valor into v_url     from privado.ajustes where clave = 'crm_url';
  select valor into v_secreto from privado.ajustes where clave = 'webhook_secreto';
  if v_url is null or v_secreto is null then
    return;
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/api/webhooks/lead',
    body := jsonb_build_object('oportunidad_id', p_id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', v_secreto
    ),
    timeout_milliseconds := 8000
  );
exception when others then
  raise warning '[AgusSolve] No se pudo avisar al CRM: %', sqlerrm;
end;
$$;

revoke all on function privado.avisar_crm_lead(uuid) from public;
grant execute on function privado.avisar_crm_lead(uuid) to anon;

create or replace function public.avisar_lead_web()
returns trigger language plpgsql as $$
begin
  if current_user = 'anon' then
    perform privado.avisar_crm_lead(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_avisar_lead_web on public.oportunidades;
create trigger trg_avisar_lead_web
  after insert on public.oportunidades
  for each row execute function public.avisar_lead_web();

-- Sustituye {{variables}} igual que renderizarPlantilla() del CRM.
create or replace function privado.renderizar(p_texto text, p_vars jsonb)
returns text language plpgsql immutable as $$
declare
  v_clave text;
  v_valor text;
  v_res   text := coalesce(p_texto, '');
begin
  for v_clave, v_valor in select key, value from jsonb_each_text(p_vars) loop
    v_res := regexp_replace(
      v_res,
      '\{\{\s*' || v_clave || '\s*\}\}',
      replace(coalesce(v_valor, ''), '\', '\\'),
      'g'
    );
  end loop;
  return regexp_replace(v_res, '\{\{\s*\w+\s*\}\}', '', 'g');
end;
$$;

-- El CRM llama a esta función cuando recibe el aviso. Ejecuta en la base de
-- datos las acciones que no salen fuera (tarea, interacción) y devuelve los
-- emails ya redactados para que el CRM los envíe con Resend.
-- Protegida por el secreto: sin él, no hace nada.
create or replace function public.webhook_lead_preparar(p_secreto text, p_oportunidad uuid)
returns table (regla_id uuid, para text, asunto text, cuerpo text)
language plpgsql security definer set search_path = public as $$
declare
  v_secreto text;
  o         public.oportunidades%rowtype;
  r         public.reglas_automatizacion%rowtype;
  p         public.plantillas_mensaje%rowtype;
  v_vars    jsonb;
  v_dias    integer;
begin
  select valor into v_secreto from privado.ajustes where clave = 'webhook_secreto';
  if v_secreto is null or p_secreto is distinct from v_secreto then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;

  select * into o from public.oportunidades where id = p_oportunidad;
  if not found then
    return;
  end if;

  v_vars := jsonb_build_object(
    'nombre', o.nombre, 'empresa', o.empresa, 'email', o.email,
    'telefono', coalesce(o.telefono, ''), 'valor', o.valor_estimado,
    'comercial', 'El equipo de AgusSolve'
  );

  for r in
    select * from public.reglas_automatizacion
    where evento = 'lead_creado' and activa
    order by fecha_creacion
  loop
    -- Idempotente: si el aviso llega dos veces, no se repite nada.
    if exists (
      select 1 from public.registro_automatizaciones ra
      where ra.regla_id = r.id and ra.oportunidad_id = o.id
    ) then
      continue;
    end if;

    begin
      if r.accion = 'enviar_email' then
        select * into p from public.plantillas_mensaje where id = r.plantilla_id;
        if not found then
          insert into public.registro_automatizaciones (regla_id, oportunidad_id, resultado, detalle)
          values (r.id, o.id, 'error', 'La regla no tiene plantilla asociada.');
          continue;
        end if;

        regla_id := r.id;
        para     := o.email;
        asunto   := privado.renderizar(coalesce(p.asunto, 'Mensaje de AgusSolve'), v_vars);
        cuerpo   := privado.renderizar(p.cuerpo, v_vars);
        return next;

      elsif r.accion = 'crear_tarea' then
        v_dias := coalesce((r.parametros->>'dias')::integer, 1);
        insert into public.tareas
          (titulo, descripcion, tipo, prioridad, fecha_vencimiento,
           oportunidad_id, contacto_id, empresa_id, asignado_a)
        values (
          privado.renderizar(coalesce(r.parametros->>'titulo', 'Seguimiento'), v_vars),
          'Creada automáticamente por la regla "' || r.nombre || '".',
          coalesce(r.parametros->>'tipo', 'seguimiento')::public.tipo_tarea,
          coalesce(r.parametros->>'prioridad', 'media')::public.prioridad,
          -- A las 9:00 hora de Madrid del día que toque, igual que en el CRM.
          ((date_trunc('day', now() at time zone 'Europe/Madrid')
            + make_interval(days => v_dias) + interval '9 hours') at time zone 'Europe/Madrid'),
          o.id, o.contacto_id, o.empresa_id, o.asignado_a
        );
        insert into public.registro_automatizaciones (regla_id, oportunidad_id, resultado, detalle)
        values (r.id, o.id, 'exito', 'Tarea creada con vencimiento en ' || v_dias || ' día(s).');

      elsif r.accion = 'registrar_interaccion' then
        insert into public.interacciones
          (oportunidad_id, contacto_id, empresa_id, tipo, asunto, descripcion)
        values (
          o.id, o.contacto_id, o.empresa_id, 'nota',
          privado.renderizar(coalesce(r.parametros->>'asunto', 'Anotación automática'), v_vars),
          privado.renderizar(coalesce(r.parametros->>'descripcion', ''), v_vars)
        );
        insert into public.registro_automatizaciones (regla_id, oportunidad_id, resultado, detalle)
        values (r.id, o.id, 'exito', 'Interacción registrada.');
      end if;
    exception when others then
      insert into public.registro_automatizaciones (regla_id, oportunidad_id, resultado, detalle)
      values (r.id, o.id, 'error', left(sqlerrm, 500));
    end;
  end loop;
end;
$$;

-- Deja constancia del resultado del envío (éxito, error o simulado).
create or replace function public.webhook_lead_registrar(
  p_secreto text, p_regla uuid, p_oportunidad uuid, p_resultado text, p_detalle text
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_secreto text;
begin
  select valor into v_secreto from privado.ajustes where clave = 'webhook_secreto';
  if v_secreto is null or p_secreto is distinct from v_secreto then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;

  insert into public.registro_automatizaciones (regla_id, oportunidad_id, resultado, detalle)
  values (
    p_regla, p_oportunidad,
    case when p_resultado in ('exito', 'error', 'omitido') then p_resultado else 'error' end,
    left(coalesce(p_detalle, ''), 500)
  );
end;
$$;

revoke all on function public.webhook_lead_preparar(text, uuid) from public;
revoke all on function public.webhook_lead_registrar(text, uuid, uuid, text, text) from public;
grant execute on function public.webhook_lead_preparar(text, uuid) to anon, authenticated;
grant execute on function public.webhook_lead_registrar(text, uuid, uuid, text, text) to anon, authenticated;

-- ============================================================================
-- 5. ROW LEVEL SECURITY: perfil activo obligatorio
-- ============================================================================

-- 5.1 Oportunidades ----------------------------------------------------------
drop policy if exists "landing_puede_insertar" on public.oportunidades;
create policy "landing_puede_insertar" on public.oportunidades
  for insert to anon
  with check (estado = 'nuevo_lead');

drop policy if exists "crm_puede_insertar" on public.oportunidades;
create policy "crm_puede_insertar" on public.oportunidades
  for insert to authenticated
  with check (public.es_miembro_activo());

drop policy if exists "crm_puede_leer" on public.oportunidades;
create policy "crm_puede_leer" on public.oportunidades
  for select to authenticated
  using (public.es_miembro_activo());

drop policy if exists "crm_puede_actualizar" on public.oportunidades;
create policy "crm_puede_actualizar" on public.oportunidades
  for update to authenticated
  using (public.es_miembro_activo())
  with check (public.es_miembro_activo());

-- 5.2 Tablas de trabajo diario: cualquier miembro activo --------------------
do $$
declare t text;
begin
  foreach t in array array[
    'empresas', 'contactos', 'oportunidad_servicios',
    'interacciones', 'tareas', 'registro_automatizaciones'
  ] loop
    execute format('drop policy if exists "equipo_lectura" on public.%I', t);
    execute format('create policy "equipo_lectura" on public.%I for select to authenticated using (public.es_miembro_activo())', t);

    execute format('drop policy if exists "equipo_escritura" on public.%I', t);
    execute format('create policy "equipo_escritura" on public.%I for insert to authenticated with check (public.es_miembro_activo())', t);

    execute format('drop policy if exists "equipo_actualiza" on public.%I', t);
    execute format('create policy "equipo_actualiza" on public.%I for update to authenticated using (public.es_miembro_activo()) with check (public.es_miembro_activo())', t);
  end loop;

  foreach t in array array['tareas', 'oportunidad_servicios', 'interacciones'] loop
    execute format('drop policy if exists "equipo_borra" on public.%I', t);
    execute format('create policy "equipo_borra" on public.%I for delete to authenticated using (public.es_miembro_activo())', t);
  end loop;
end$$;

-- 5.3 Configuración: la ve el equipo, la cambia un admin ---------------------
do $$
declare t text;
begin
  foreach t in array array['servicios', 'plantillas_mensaje', 'reglas_automatizacion'] loop
    execute format('drop policy if exists "equipo_lectura" on public.%I', t);
    execute format('create policy "equipo_lectura" on public.%I for select to authenticated using (public.es_miembro_activo())', t);

    execute format('drop policy if exists "equipo_escritura" on public.%I', t);
    execute format('drop policy if exists "admin_escritura" on public.%I', t);
    execute format('create policy "admin_escritura" on public.%I for insert to authenticated with check (public.es_admin())', t);

    execute format('drop policy if exists "equipo_actualiza" on public.%I', t);
    execute format('drop policy if exists "admin_actualiza" on public.%I', t);
    execute format('create policy "admin_actualiza" on public.%I for update to authenticated using (public.es_admin()) with check (public.es_admin())', t);

    execute format('drop policy if exists "admin_borra" on public.%I', t);
    execute format('create policy "admin_borra" on public.%I for delete to authenticated using (public.es_admin())', t);
  end loop;
end$$;

-- 5.4 Perfiles ---------------------------------------------------------------
-- Cada uno ve su propio perfil siempre (para mostrarle "cuenta pendiente").
-- Al resto del equipo solo lo ve un miembro activo.
drop policy if exists "perfiles_lectura" on public.perfiles;
create policy "perfiles_lectura" on public.perfiles
  for select to authenticated
  using (id = auth.uid() or public.es_miembro_activo());

drop policy if exists "perfiles_propio" on public.perfiles;
create policy "perfiles_propio" on public.perfiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "perfiles_admin" on public.perfiles;
create policy "perfiles_admin" on public.perfiles
  for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- 5.5 Vistas: que respeten el RLS de quien consulta --------------------------
alter view public.vista_resumen_pipeline      set (security_invoker = on);
alter view public.vista_rendimiento_comercial set (security_invoker = on);
alter view public.vista_evolucion_mensual     set (security_invoker = on);

-- ============================================================================
-- 6. COMPROBACIÓN
-- Copia el valor de `webhook_secret` a Vercel → CRM → WEBHOOK_SECRET.
-- ============================================================================
select
  (select count(*) from public.perfiles where activo)                 as perfiles_activos,
  (select count(*) from public.perfiles where rol = 'admin' and activo) as admins,
  (select valor from privado.ajustes where clave = 'webhook_secreto') as webhook_secret;
