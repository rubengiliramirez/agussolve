-- ============================================================================
-- AgusSolve — Migración 002a: nuevos valores del enum de fases
--
-- IMPORTANTE: ejecuta ESTE script SOLO, y pulsa Run. Después ejecuta el 002.
-- Postgres no permite añadir un valor a un enum y usarlo en la misma
-- transacción, por eso va separado.
-- ============================================================================

alter type public.estado_oportunidad add value if not exists 'negociacion'  after 'propuesta_enviada';
alter type public.estado_oportunidad add value if not exists 'cerrado_perdido' after 'cerrado_ganado';

-- Comprobación: debe listar 6 fases en orden.
select unnest(enum_range(null::public.estado_oportunidad)) as fases;
