-- ============================================================================
-- Módulo Web · Datos de prueba de la fase 2 (OPCIONAL)
-- ----------------------------------------------------------------------------
-- Para ver la lista /web con contenido antes de que exista el asistente de
-- creación (fase 3). Todo lleva el prefijo «QA-» y se borra con el bloque del
-- final. Ejecútalo DESPUÉS de la migración 20261125100000_modulo_web.sql.
--
-- Crea:
--   · la empresa «QA- Panadería Web»;
--   · una web en borrador y otra publicada (con portada y contacto);
--   · 2 mensajes sin leer en la publicada, enviados como lo haría un visitante.
--
-- Publicar exige un administrador (DW8). En el SQL Editor no hay sesión, así
-- que el bloque se hace pasar por el primer administrador activo solo durante
-- esta transacción (set_config(..., true)).
-- ============================================================================

begin;

select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.perfiles where rol = 'admin' and activo order by fecha_creacion limit 1))::text,
  true);

insert into public.empresas (id, nombre, ciudad, telefono)
values ('9e000000-0000-4000-8000-000000000001', 'QA- Panadería Web', 'Zaragoza', '976 000 000')
on conflict (id) do nothing;

-- Web en borrador
insert into public.sitios_web (id, empresa_id, plantilla, nombre, direccion)
values ('9e000000-0000-4000-8000-000000000010', '9e000000-0000-4000-8000-000000000001',
        'profesional', 'QA- Web en borrador', 'qa-borrador')
on conflict (id) do nothing;

-- Web que se publica
insert into public.sitios_web (id, empresa_id, plantilla, nombre, direccion)
values ('9e000000-0000-4000-8000-000000000020', '9e000000-0000-4000-8000-000000000001',
        'comercio', 'QA- Web publicada', 'qa-publicada')
on conflict (id) do nothing;

insert into public.paginas_web (id, sitio_id, titulo, ruta, es_inicio, orden) values
  ('9e000000-0000-4000-8000-000000000021', '9e000000-0000-4000-8000-000000000020', 'Inicio', '', true, 1),
  ('9e000000-0000-4000-8000-000000000022', '9e000000-0000-4000-8000-000000000020', 'Contacto', 'contacto', false, 2)
on conflict (id) do nothing;

insert into public.secciones_web (id, pagina_id, tipo, orden, contenido) values
  ('9e000000-0000-4000-8000-000000000031', '9e000000-0000-4000-8000-000000000021', 'portada', 1,
   '{"titulo": "QA- Pan recién hecho", "subtitulo": "Datos de prueba del módulo Web", "boton_texto": "Escríbenos", "boton_enlace": "/contacto"}'),
  ('9e000000-0000-4000-8000-000000000032', '9e000000-0000-4000-8000-000000000022', 'contacto', 1,
   '{"titulo": "Contacto", "telefono": "976 000 000", "formulario": true}')
on conflict (id) do nothing;

select public.publicar_sitio('9e000000-0000-4000-8000-000000000020', 'QA- primera publicación')
 where not exists (select 1 from public.versiones_web where sitio_id = '9e000000-0000-4000-8000-000000000020');

commit;

-- Un cambio después de publicar: la lista debe decir «Hay cambios sin publicar».
-- OJO: el SQL Editor de Supabase ejecuta todo el script en una sola transacción
-- y now() vale lo mismo para la publicación y para este cambio. Para verlo,
-- ejecuta esta sentencia otra vez, sola, después del script.
update public.secciones_web set contenido = contenido || '{"subtitulo": "Cambio sin publicar"}'
 where id = '9e000000-0000-4000-8000-000000000031';

-- Dos mensajes, por la misma puerta que el formulario de la web
select public.recibir_mensaje_web('qa-publicada', 'QA- Visitante', 'qa+visitante@example.com', null,
                                  'Mensaje de prueba 1', true, 'qa-prueba')
 where (select count(*) from public.mensajes_web where sitio_id = '9e000000-0000-4000-8000-000000000020') < 2;
select public.recibir_mensaje_web('qa-publicada', 'QA- Visitante', 'qa+visitante@example.com', null,
                                  'Mensaje de prueba 2', true, 'qa-prueba')
 where (select count(*) from public.mensajes_web where sitio_id = '9e000000-0000-4000-8000-000000000020') < 2;

-- Comprobación: qa-borrador (borrador) y qa-publicada (publicada, versión 1, 2 mensajes)
select s.direccion, s.estado, s.version_publicada,
       (select count(*) from public.mensajes_web m where m.sitio_id = s.id and not m.leido) as mensajes_sin_leer,
       s.fecha_edicion > s.fecha_publicacion as cambios_sin_publicar
  from public.sitios_web s where s.nombre like 'QA-%' order by s.direccion;

-- ============================================================================
-- LIMPIEZA: cuando termines, ejecuta solo esto (borra todo lo de arriba).
-- Las páginas, secciones, versiones y mensajes se van en cascada.
-- ============================================================================
-- begin;
-- select set_config('request.jwt.claims',
--   json_build_object('sub', (select id from public.perfiles where rol = 'admin' and activo order by fecha_creacion limit 1))::text, true);
-- delete from public.sitios_web where id in ('9e000000-0000-4000-8000-000000000010', '9e000000-0000-4000-8000-000000000020');
-- delete from public.empresas where id = '9e000000-0000-4000-8000-000000000001';
-- commit;
