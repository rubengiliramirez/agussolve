-- ============================================================================
-- 017 · Asistente IA: conversaciones, registro, correos y puntuación de leads
-- ----------------------------------------------------------------------------
-- El agente nunca usa la clave de servicio: todo lo hace con la sesión de
-- quien le habla, así que solo ve y toca lo que su rol permite (RLS).
--
-- agente_registros SOLO admite inserciones: nadie puede modificar ni borrar
-- una fila, ni siquiera un administrador desde la app. Una escritura deja
-- tres filas enlazadas:
--     propuesta  →  confirmada (la crea el usuario con confirmar_propuesta)
--                →  ejecutada | error
-- La base de datos impide registrar como ejecutada una escritura que no
-- tenga su confirmación, y que la misma propuesta se ejecute dos veces.
-- ============================================================================

-- 1. Conversaciones y mensajes ----------------------------------------------------
create table if not exists public.agente_conversaciones (
  id                    uuid primary key default gen_random_uuid(),
  usuario_id            uuid references public.perfiles(id) on delete cascade default auth.uid(),
  canal                 text not null default 'copiloto' check (canal in ('copiloto', 'bot_web', 'ocr', 'correo')),
  visitante             text check (visitante is null or char_length(visitante) <= 64),
  titulo                text check (titulo is null or char_length(titulo) <= 200),
  contexto              jsonb,
  fecha_inicio          timestamptz not null default now(),
  fecha_ultimo_mensaje  timestamptz not null default now(),
  -- Las conversaciones internas tienen dueño; las del bot web, un visitante anónimo
  check ((canal = 'bot_web') = (usuario_id is null)),
  check (canal <> 'bot_web' or visitante is not null)
);
create index if not exists agente_conversaciones_usuario_idx on public.agente_conversaciones (usuario_id, fecha_ultimo_mensaje desc);

create table if not exists public.agente_mensajes (
  id               uuid primary key default gen_random_uuid(),
  conversacion_id  uuid not null references public.agente_conversaciones(id) on delete cascade,
  rol              text not null check (rol in ('user', 'assistant', 'tool')),
  contenido        text not null check (char_length(contenido) <= 20000),
  herramientas     jsonb,
  fecha            timestamptz not null default now()
);
create index if not exists agente_mensajes_conversacion_idx on public.agente_mensajes (conversacion_id, fecha);

-- 2. Registro (solo inserciones) ----------------------------------------------------
create table if not exists public.agente_registros (
  id                  uuid primary key default gen_random_uuid(),
  conversacion_id     uuid references public.agente_conversaciones(id) on delete set null,
  usuario_id          uuid references public.perfiles(id) on delete set null default auth.uid(),
  tipo                text not null check (tipo in ('llm', 'lectura', 'escritura')),
  herramienta         text check (herramienta is null or char_length(herramienta) <= 80),
  argumentos          jsonb,
  estado              text not null check (estado in ('ejecutada', 'propuesta', 'confirmada', 'rechazada', 'error')),
  registro_origen_id  uuid references public.agente_registros(id) on delete restrict,
  resultado           jsonb,
  modelo              text,
  tokens_entrada      integer check (tokens_entrada is null or tokens_entrada >= 0),
  tokens_salida       integer check (tokens_salida is null or tokens_salida >= 0),
  duracion_ms         integer check (duracion_ms is null or duracion_ms >= 0),
  error               text check (error is null or char_length(error) <= 2000),
  fecha               timestamptz not null default now(),
  -- Las propuestas, confirmaciones y rechazos solo existen para escrituras
  check (estado not in ('propuesta', 'confirmada', 'rechazada') or tipo = 'escritura'),
  check ((estado in ('confirmada', 'rechazada')) <= (registro_origen_id is not null))
);
create index if not exists agente_registros_usuario_idx on public.agente_registros (usuario_id, fecha desc);
create index if not exists agente_registros_conversacion_idx on public.agente_registros (conversacion_id, fecha);
-- Una propuesta se decide una vez y se ejecuta una vez
create unique index if not exists agente_registros_una_decision
  on public.agente_registros (registro_origen_id) where estado in ('confirmada', 'rechazada');
create unique index if not exists agente_registros_una_ejecucion
  on public.agente_registros (registro_origen_id) where estado in ('ejecutada', 'error') and registro_origen_id is not null;

create or replace function public.validar_registro_agente()
returns trigger language plpgsql as $$
declare v_origen public.agente_registros;
begin
  if tg_op <> 'INSERT' then
    raise exception 'El registro del agente no se puede modificar ni borrar.' using errcode = '42501';
  end if;

  -- Desde la app, cada uno solo escribe filas a su nombre
  if auth.uid() is not null then
    new.usuario_id := auth.uid();
  end if;

  if new.estado in ('confirmada', 'rechazada')
     and current_setting('agussolve.decision_agente', true) is distinct from 'si' then
    raise exception 'Las confirmaciones solo se registran con el botón de confirmar.' using errcode = '42501';
  end if;

  if new.tipo = 'escritura' and new.estado in ('ejecutada', 'error', 'confirmada', 'rechazada') then
    select * into v_origen from public.agente_registros where id = new.registro_origen_id;
    if v_origen.id is null then
      raise exception 'Una escritura del agente necesita su propuesta.' using errcode = '42501';
    end if;
    if new.estado in ('ejecutada', 'error') then
      v_origen := null;
      select * into v_origen from public.agente_registros
       where registro_origen_id = new.registro_origen_id and estado = 'confirmada';
      if v_origen.id is null then
        raise exception 'Esta escritura no se ha confirmado: el agente no puede ejecutarla.' using errcode = '42501';
      end if;
      if v_origen.usuario_id is distinct from new.usuario_id then
        raise exception 'La confirmación es de otra persona.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_validar_registro_agente on public.agente_registros;
create trigger trg_validar_registro_agente before insert or update or delete on public.agente_registros
  for each row execute function public.validar_registro_agente();

-- Confirmar o rechazar una propuesta (solo la persona a la que se le hizo)
create or replace function public.decidir_propuesta(p_registro uuid, p_confirmar boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r     public.agente_registros;
  v_id  uuid;
begin
  select * into r from public.agente_registros where id = p_registro for update;
  if not found or r.estado <> 'propuesta' then raise exception 'La propuesta no existe.'; end if;
  if r.usuario_id is distinct from auth.uid() then
    raise exception 'Solo quien recibió la propuesta puede confirmarla.' using errcode = '42501';
  end if;
  if r.fecha < now() - interval '30 minutes' then
    raise exception 'La propuesta ha caducado (30 minutos). Pídesela otra vez al asistente.';
  end if;

  perform set_config('agussolve.decision_agente', 'si', true);
  insert into public.agente_registros (conversacion_id, usuario_id, tipo, herramienta, argumentos, estado, registro_origen_id)
  values (r.conversacion_id, r.usuario_id, 'escritura', r.herramienta, r.argumentos,
          case when p_confirmar then 'confirmada' else 'rechazada' end, r.id)
  returning id into v_id;
  perform set_config('agussolve.decision_agente', '', true);
  return v_id;
exception when unique_violation then
  raise exception 'Esta propuesta ya se había confirmado o rechazado.';
end $$;
revoke all on function public.decidir_propuesta(uuid, boolean) from public, anon;
grant execute on function public.decidir_propuesta(uuid, boolean) to authenticated;

-- 3. Correos entrantes (pegados o subidos como .eml: no se conecta ningún buzón) --
create table if not exists public.correos_entrantes (
  id                   uuid primary key default gen_random_uuid(),
  remitente            text not null check (char_length(remitente) <= 320),
  asunto               text check (asunto is null or char_length(asunto) <= 500),
  cuerpo               text not null check (char_length(cuerpo) <= 50000),
  recibido_en          timestamptz not null default now(),
  origen               text not null default 'pegado' check (origen in ('pegado', 'eml')),
  clasificacion        text check (clasificacion in ('lead', 'cliente', 'proveedor', 'cobro', 'spam', 'otro')),
  analisis             jsonb,
  contacto_id          uuid references public.contactos(id) on delete set null,
  oportunidad_id       uuid references public.oportunidades(id) on delete set null,
  factura_recibida_id  uuid references public.facturas_recibidas(id) on delete set null,
  estado               text not null default 'pendiente' check (estado in ('pendiente', 'procesado', 'descartado')),
  procesado_por        uuid references public.perfiles(id) on delete set null,
  creado_por           uuid references public.perfiles(id) on delete set null default auth.uid(),
  fecha_creacion       timestamptz not null default now()
);
create index if not exists correos_estado_idx on public.correos_entrantes (estado, recibido_en desc);

-- 4. Puntuación de leads (historial: la última es la vigente) ---------------------
create table if not exists public.puntuaciones_lead (
  id              uuid primary key default gen_random_uuid(),
  oportunidad_id  uuid not null references public.oportunidades(id) on delete cascade,
  puntuacion      integer not null check (puntuacion between 0 and 100),
  motivo          text check (motivo is null or char_length(motivo) <= 2000),
  factores        jsonb,
  metodo          text not null check (metodo in ('reglas', 'ia')),
  modelo          text,
  calculada_por   uuid references public.perfiles(id) on delete set null default auth.uid(),
  fecha           timestamptz not null default now()
);
create index if not exists puntuaciones_oportunidad_idx on public.puntuaciones_lead (oportunidad_id, fecha desc);

create or replace view public.vista_puntuacion_actual with (security_invoker = on) as
select distinct on (oportunidad_id) oportunidad_id, puntuacion, motivo, metodo, fecha
  from public.puntuaciones_lead
 order by oportunidad_id, fecha desc;

-- 5. Permisos -------------------------------------------------------------------------
alter table public.agente_conversaciones enable row level security;
alter table public.agente_mensajes       enable row level security;
alter table public.agente_registros      enable row level security;

-- Conversaciones y mensajes: cada uno las suyas (también el admin: son privadas)
drop policy if exists "agente_conv_propias" on public.agente_conversaciones;
create policy "agente_conv_propias" on public.agente_conversaciones for all to authenticated
  using (usuario_id = auth.uid() and public.es_cuenta_activa())
  with check (usuario_id = auth.uid() and canal <> 'bot_web' and public.es_cuenta_activa());

drop policy if exists "agente_mensajes_propios" on public.agente_mensajes;
create policy "agente_mensajes_propios" on public.agente_mensajes for all to authenticated
  using (exists (select 1 from public.agente_conversaciones c where c.id = conversacion_id and c.usuario_id = auth.uid()))
  with check (exists (select 1 from public.agente_conversaciones c where c.id = conversacion_id and c.usuario_id = auth.uid()));

-- Registro: cada uno ve lo suyo; el admin lo ve todo. Nadie lo cambia.
drop policy if exists "agente_registros_lectura" on public.agente_registros;
create policy "agente_registros_lectura" on public.agente_registros for select to authenticated
  using (usuario_id = auth.uid() or public.tiene_rol('admin'));
drop policy if exists "agente_registros_alta" on public.agente_registros;
create policy "agente_registros_alta" on public.agente_registros for insert to authenticated
  with check (usuario_id = auth.uid() and public.es_cuenta_activa());
revoke update, delete, truncate on public.agente_registros from anon, authenticated;
revoke all on public.agente_registros from anon;

select privado.politicas_por_rol('correos_entrantes', '{admin,comercial,administracion}', '{admin,comercial,administracion}', '{admin,comercial,administracion}', '{admin}');
select privado.politicas_por_rol('puntuaciones_lead', '{admin,comercial,administracion}', '{admin,comercial}',                '{}',                               '{}');
revoke update, delete on public.puntuaciones_lead from authenticated;

-- Comprobación ---------------------------------------------------------------
select tablename, count(*) as politicas
  from pg_policies
 where tablename in ('agente_conversaciones', 'agente_mensajes', 'agente_registros', 'correos_entrantes', 'puntuaciones_lead')
 group by tablename order by tablename;
