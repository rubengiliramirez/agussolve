-- ============================================================================
-- AgusSolve — Migración 001: tabla `oportunidades`
-- Ejecutar en: Supabase Dashboard > SQL Editor > New query > Run
-- (o con Supabase CLI: `supabase db push`)
-- ============================================================================

-- 1. Extensión para generar UUIDs -------------------------------------------
create extension if not exists "pgcrypto";

-- 2. Tipo enumerado con las 4 fases del pipeline ----------------------------
-- Coincide con las 4 columnas del Kanban del CRM.
do $$
begin
  if not exists (select 1 from pg_type where typname = 'estado_oportunidad') then
    create type public.estado_oportunidad as enum (
      'nuevo_lead',
      'en_contacto',
      'propuesta_enviada',
      'cerrado_ganado'
    );
  end if;
end$$;

-- 3. Tabla principal --------------------------------------------------------
create table if not exists public.oportunidades (
  id              uuid primary key default gen_random_uuid(),
  nombre          text not null check (char_length(trim(nombre)) between 2 and 120),
  empresa         text not null check (char_length(trim(empresa)) between 2 and 160),
  email           text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefono        text check (telefono is null or char_length(telefono) <= 30),
  mensaje         text check (mensaje is null or char_length(mensaje) <= 4000),
  estado          public.estado_oportunidad not null default 'nuevo_lead',
  fecha_creacion  timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);

comment on table  public.oportunidades is 'Leads captados desde la landing pública de AgusSolve.';
comment on column public.oportunidades.estado is 'Fase del pipeline comercial mostrada en el Kanban del CRM.';

-- 3b. OPCIONAL: si quieres mostrar el importe € que aparece en el mockup del
--     Kanban, descomenta esta columna y el CRM la pintará automáticamente.
-- alter table public.oportunidades
--   add column if not exists valor_estimado numeric(12,2);

-- 4. Índices ----------------------------------------------------------------
-- El dashboard filtra por estado y ordena por fecha: índice compuesto.
create index if not exists oportunidades_estado_fecha_idx
  on public.oportunidades (estado, fecha_creacion desc);

create index if not exists oportunidades_email_idx
  on public.oportunidades (lower(email));

-- 5. Trigger de fecha_actualizacion -----------------------------------------
create or replace function public.set_fecha_actualizacion()
returns trigger
language plpgsql
as $$
begin
  new.fecha_actualizacion = now();
  return new;
end;
$$;

drop trigger if exists trg_oportunidades_updated on public.oportunidades;
create trigger trg_oportunidades_updated
  before update on public.oportunidades
  for each row execute function public.set_fecha_actualizacion();

-- 6. Row Level Security -----------------------------------------------------
-- Esta es la pieza clave del modelo de seguridad: la ANON_KEY va incrustada
-- en el HTML público, así que el rol `anon` SOLO puede insertar. Leer y
-- actualizar queda reservado a usuarios autenticados (el CRM).
alter table public.oportunidades enable row level security;

drop policy if exists "landing_puede_insertar" on public.oportunidades;
create policy "landing_puede_insertar"
  on public.oportunidades
  for insert
  to anon, authenticated
  with check (
    -- Un lead recién creado siempre nace en la primera fase:
    -- impide que alguien inyecte filas ya marcadas como ganadas.
    estado = 'nuevo_lead'
  );

drop policy if exists "crm_puede_leer" on public.oportunidades;
create policy "crm_puede_leer"
  on public.oportunidades
  for select
  to authenticated
  using (true);

drop policy if exists "crm_puede_actualizar" on public.oportunidades;
create policy "crm_puede_actualizar"
  on public.oportunidades
  for update
  to authenticated
  using (true)
  with check (true);

-- Nota: no se crea policy de DELETE. Sin policy, nadie (salvo service_role)
-- puede borrar filas. Es intencionado: los leads no se borran, se archivan.

-- 7. Permisos de esquema ----------------------------------------------------
grant usage on schema public to anon, authenticated;
grant insert on public.oportunidades to anon;
grant select, insert, update on public.oportunidades to authenticated;

-- 8. Datos de prueba (opcional, para ver el Kanban poblado) -----------------
-- insert into public.oportunidades (nombre, empresa, email, telefono, mensaje, estado) values
--   ('Carlos Mendoza',    'Iberia Retail Solutions', 'c.mendoza@iberiaretail.com', '+34 600 111 222', 'Migración Cloud AWS desde on-premise.',        'nuevo_lead'),
--   ('Laura Valenzuela',  'Finova Tech S.L.',        'l.valenzuela@finova.tech',   '+34 600 333 444', 'Consultoría IT y pipelines DevOps.',           'en_contacto'),
--   ('Javier Ortega',     'Nexus Logistics Corp',    'j.ortega@nexuslog.com',      '+34 600 555 666', 'Automatización de flujos de facturación.',     'propuesta_enviada'),
--   ('Marta Ruiz',        'Delta Health Group',      'm.ruiz@deltahealth.es',      '+34 600 777 888', 'Arquitectura multi-región con alta disponibilidad.', 'cerrado_ganado');
