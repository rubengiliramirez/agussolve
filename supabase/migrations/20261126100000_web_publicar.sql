-- ============================================================================
-- 024 · Módulo Web, fase 5: publicar y restaurar versiones
-- ----------------------------------------------------------------------------
-- Decisiones de la fase 1 (docs/modulo-web/fase-1-plan-y-modelo.md):
--   DW6  El visitante lee la última versión publicada, nunca el borrador.
--   DW13 Una versión no se cambia nunca; «Restaurar» la copia al borrador y
--        NO publica sola.
--
-- 1. La instantánea guarda también las imágenes de la web (ruta y texto
--    alternativo). El visitante no puede leer recursos_web (RLS), así que la
--    web pública necesita llevarlas dentro de la versión. Además así el texto
--    alternativo publicado tampoco cambia hasta volver a publicar.
-- 2. restaurar_version(): copia una versión al borrador en una transacción.
--
-- Se ejecuta entera en el SQL Editor. Es repetible: se puede lanzar dos veces.
-- ============================================================================

begin;

-- 1. Instantánea con las imágenes ------------------------------------------------
create or replace function privado.instantanea_sitio(p_sitio uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sitio', jsonb_build_object(
      'id', s.id, 'nombre', s.nombre, 'direccion', s.direccion, 'plantilla', s.plantilla,
      'diseno', s.diseno, 'seo', s.seo),
    'empresa', jsonb_build_object(
      'nombre', e.nombre, 'cif', e.cif, 'direccion', e.direccion, 'codigo_postal', e.codigo_postal,
      'ciudad', e.ciudad, 'provincia', e.provincia, 'telefono', e.telefono,
      'email', e.email_facturacion),
    'paginas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'titulo', p.titulo, 'ruta', p.ruta, 'es_inicio', p.es_inicio,
               'en_menu', p.en_menu, 'tipo', p.tipo,
               'seo_titulo', p.seo_titulo, 'seo_descripcion', p.seo_descripcion,
               'secciones', coalesce((
                 select jsonb_agg(jsonb_build_object('id', sc.id, 'tipo', sc.tipo, 'contenido', sc.contenido)
                                  order by sc.orden, sc.fecha_creacion)
                   from public.secciones_web sc
                  where sc.pagina_id = p.id and sc.visible), '[]'::jsonb))
             order by p.orden, p.fecha_creacion)
        from public.paginas_web p where p.sitio_id = s.id), '[]'::jsonb),
    -- id de la imagen → su ruta en el bucket y su texto alternativo
    'imagenes', coalesce((
      select jsonb_object_agg(r.id::text, jsonb_build_object(
               'ruta', r.ruta, 'alt', coalesce(r.texto_alternativo, ''), 'ancho', r.ancho, 'alto', r.alto))
        from public.recursos_web r where r.sitio_id = s.id), '{}'::jsonb))
  from public.sitios_web s
  join public.empresas e on e.id = s.empresa_id
  where s.id = p_sitio;
$$;
revoke all on function privado.instantanea_sitio(uuid) from public, anon, authenticated;

-- 2. Restaurar una versión al borrador (DW13) -------------------------------------------
-- SECURITY INVOKER: borra e inserta con la sesión de quien la llama, así que
-- RLS decide igual que si lo hiciera a mano (admin y comercial). Todo o nada:
-- si algo falla, el borrador queda como estaba.
-- Las páginas y secciones vuelven con sus mismos id. Las secciones que
-- estaban ocultas al publicar no están en la versión y no vuelven.
create or replace function public.restaurar_version(p_version uuid)
returns uuid language plpgsql set search_path = public as $$
declare
  v_sitio uuid;
  v_inst jsonb;
  v_plantilla text;
  v_pagina jsonb;
  v_n_pagina bigint;
  v_seccion jsonb;
  v_n_seccion bigint;
begin
  if not public.tiene_rol('admin', 'comercial') then
    raise exception 'Solo un comercial o un administrador puede restaurar una versión.' using errcode = '42501';
  end if;

  select sitio_id, instantanea into v_sitio, v_inst from public.versiones_web where id = p_version;
  if v_sitio is null then
    raise exception 'La versión no existe.' using errcode = 'P0002';
  end if;

  -- Bloquea la web: nadie publica ni restaura a la vez
  perform 1 from public.sitios_web where id = v_sitio for update;

  -- La plantilla de la versión, si sigue en el catálogo
  v_plantilla := v_inst -> 'sitio' ->> 'plantilla';
  update public.sitios_web
     set diseno = coalesce(v_inst -> 'sitio' -> 'diseno', '{}'::jsonb),
         seo = coalesce(v_inst -> 'sitio' -> 'seo', '{}'::jsonb),
         plantilla = case when exists (select 1 from public.plantillas_web where clave = v_plantilla)
                          then v_plantilla else plantilla end
   where id = v_sitio;

  delete from public.paginas_web where sitio_id = v_sitio;   -- sus secciones caen en cascada

  for v_pagina, v_n_pagina in
    select e, n from jsonb_array_elements(v_inst -> 'paginas') with ordinality as t(e, n)
  loop
    insert into public.paginas_web (id, sitio_id, titulo, ruta, es_inicio, en_menu, orden, tipo, seo_titulo, seo_descripcion)
    values ((v_pagina ->> 'id')::uuid, v_sitio, v_pagina ->> 'titulo', v_pagina ->> 'ruta',
            (v_pagina ->> 'es_inicio')::boolean, (v_pagina ->> 'en_menu')::boolean, v_n_pagina,
            v_pagina ->> 'tipo', v_pagina ->> 'seo_titulo', v_pagina ->> 'seo_descripcion');

    for v_seccion, v_n_seccion in
      select e, n from jsonb_array_elements(v_pagina -> 'secciones') with ordinality as t(e, n)
    loop
      insert into public.secciones_web (id, pagina_id, tipo, orden, visible, contenido)
      values ((v_seccion ->> 'id')::uuid, (v_pagina ->> 'id')::uuid, v_seccion ->> 'tipo', v_n_seccion,
              true, v_seccion -> 'contenido');
    end loop;
  end loop;

  return v_sitio;
end $$;
revoke all on function public.restaurar_version(uuid) from public, anon;
grant execute on function public.restaurar_version(uuid) to authenticated;

commit;

-- Comprobación -------------------------------------------------------------------
select 'restaurar_version' as que, count(*)::text as valor
  from pg_proc where proname = 'restaurar_version' and pronamespace = 'public'::regnamespace
union all
select 'instantanea con imagenes',
       (position('imagenes' in pg_get_functiondef('privado.instantanea_sitio(uuid)'::regprocedure)) > 0)::text;
