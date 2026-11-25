-- ============================================================================
-- 023 · Módulo Web (fase 3): crear una web con sus páginas de una sola vez
-- ----------------------------------------------------------------------------
-- Crear una web son varias inserciones: la web, sus páginas y las secciones de
-- cada página. Si una falla a mitad, no puede quedar una web a medias (y un
-- comercial no podría borrarla: solo borra el administrador). Por eso va todo
-- en una función, que Postgres ejecuta en una sola transacción.
--
-- Es SECURITY INVOKER (la de por defecto): se ejecuta con los permisos de
-- quien la llama, así que RLS, los checks y los triggers de la migración 022
-- siguen decidiendo igual que si las inserciones se hicieran una a una.
-- El contenido de cada sección ya llega validado por zod desde la API.
--
-- p_datos = {
--   empresa_id, plantilla, nombre, direccion, diseno: {...}, seo: {...},
--   paginas: [{ titulo, ruta, es_inicio, en_menu, tipo, orden,
--               secciones: [{ tipo, orden, contenido }] }]
-- }
-- ============================================================================

create or replace function public.crear_sitio(p_datos jsonb)
returns uuid language plpgsql set search_path = public as $$
declare
  v_sitio  uuid;
  v_pagina uuid;
  pg       jsonb;
  sc       jsonb;
begin
  if jsonb_typeof(p_datos -> 'paginas') is distinct from 'array'
     or jsonb_array_length(p_datos -> 'paginas') = 0 then
    raise exception 'La web necesita al menos una página.' using errcode = 'P0001';
  end if;

  insert into public.sitios_web (empresa_id, plantilla, nombre, direccion, diseno, seo)
  values ((p_datos ->> 'empresa_id')::uuid,
          p_datos ->> 'plantilla',
          p_datos ->> 'nombre',
          p_datos ->> 'direccion',
          coalesce(p_datos -> 'diseno', '{}'::jsonb),
          coalesce(p_datos -> 'seo', '{}'::jsonb))
  returning id into v_sitio;

  for pg in select * from jsonb_array_elements(p_datos -> 'paginas') loop
    insert into public.paginas_web (sitio_id, titulo, ruta, es_inicio, en_menu, tipo, orden)
    values (v_sitio,
            pg ->> 'titulo',
            coalesce(pg ->> 'ruta', ''),
            coalesce((pg ->> 'es_inicio')::boolean, false),
            coalesce((pg ->> 'en_menu')::boolean, true),
            coalesce(pg ->> 'tipo', 'normal'),
            coalesce((pg ->> 'orden')::integer, 0))
    returning id into v_pagina;

    for sc in select * from jsonb_array_elements(coalesce(pg -> 'secciones', '[]'::jsonb)) loop
      insert into public.secciones_web (pagina_id, tipo, orden, contenido)
      values (v_pagina, sc ->> 'tipo', coalesce((sc ->> 'orden')::integer, 0),
              coalesce(sc -> 'contenido', '{}'::jsonb));
    end loop;
  end loop;

  return v_sitio;
end $$;

revoke all on function public.crear_sitio(jsonb) from public, anon;
grant execute on function public.crear_sitio(jsonb) to authenticated;

-- Comprobación: debe salir 1
select count(*) as funcion_crear_sitio from pg_proc where proname = 'crear_sitio';
