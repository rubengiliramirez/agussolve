-- ============================================================================
-- 021 · RLS: funciones de permisos evaluadas una vez por consulta (OPCIONAL)
--
-- Recomendación de Supabase («RLS performance»): dentro de una política,
-- `auth.uid()` o una función como `es_gestor_rrhh()` se evalúa en cada fila;
-- envuelta en `(select …)`, Postgres la calcula una sola vez por consulta.
-- Casi todas las de ventas y facturación ya lo hacían
-- (`(select tiene_rol(...))`); aquí se igualan las 37 de 129 que faltaban:
-- agente, RRHH, perfiles y almacenamiento.
--
-- NO cambia quién puede ver o tocar qué: cada política conserva exactamente
-- la misma condición; solo cambia cuándo se evalúa. Todas las funciones son
-- STABLE (mismo resultado durante la consulta), por eso es equivalente.
--
-- Va aparte de los índices porque modifica políticas (no tablas). Ejecútalo
-- solo si quieres aplicar también esta optimización.
-- ============================================================================

-- Todo o nada: si una política falla (p. ej. no existe con ese nombre), no se aplica ninguna
begin;

alter policy "agente_conv_propias" on public.agente_conversaciones
  using (((usuario_id = ( SELECT auth.uid())) AND ( SELECT es_cuenta_activa())))
  with check (((usuario_id = ( SELECT auth.uid())) AND (canal <> 'bot_web'::text) AND ( SELECT es_cuenta_activa())));

alter policy "agente_mensajes_propios" on public.agente_mensajes
  using ((EXISTS ( SELECT 1
   FROM agente_conversaciones c
  WHERE ((c.id = agente_mensajes.conversacion_id) AND (c.usuario_id = ( SELECT auth.uid()))))))
  with check ((EXISTS ( SELECT 1
   FROM agente_conversaciones c
  WHERE ((c.id = agente_mensajes.conversacion_id) AND (c.usuario_id = ( SELECT auth.uid()))))));

alter policy "agente_registros_alta" on public.agente_registros
  with check (((usuario_id = ( SELECT auth.uid())) AND ( SELECT es_cuenta_activa())));

alter policy "agente_registros_lectura" on public.agente_registros
  using (((usuario_id = ( SELECT auth.uid())) OR ( SELECT tiene_rol(VARIADIC ARRAY['admin'::text]))));

alter policy "rrhh_admin" on public.candidatos
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_admin_lectura" on public.candidatos_cambios_fase
  using (( SELECT es_gestor_rrhh()));

alter policy "rrhh_admin" on public.empleados
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_lectura" on public.empleados
  using ((( SELECT es_gestor_rrhh()) OR (perfil_id = ( SELECT auth.uid()))));

alter policy "rrhh_admin" on public.evaluaciones
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_lectura" on public.evaluaciones
  using ((( SELECT es_gestor_rrhh()) OR (empleado_id = ( SELECT mi_empleado_id()))));

alter policy "rrhh_lectura" on public.evaluaciones_historial
  using ((( SELECT es_gestor_rrhh()) OR (empleado_id = ( SELECT mi_empleado_id()))));

alter policy "festivos_admin" on public.festivos
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "festivos_lectura" on public.festivos
  using (( SELECT es_cuenta_activa()));

alter policy "rrhh_admin" on public.fichajes
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_cerrar_propio" on public.fichajes
  using (((empleado_id = ( SELECT mi_empleado_id())) AND (salida IS NULL)))
  with check ((empleado_id = ( SELECT mi_empleado_id())));

alter policy "rrhh_fichar_propio" on public.fichajes
  with check (((empleado_id = ( SELECT mi_empleado_id())) AND ( SELECT es_cuenta_activa())));

alter policy "rrhh_lectura" on public.fichajes
  using ((( SELECT es_gestor_rrhh()) OR (empleado_id = ( SELECT mi_empleado_id()))));

alter policy "rrhh_admin" on public.nominas
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_firmar_nomina" on public.nominas
  using (((empleado_id = ( SELECT mi_empleado_id())) AND (firmada_en IS NULL)))
  with check ((empleado_id = ( SELECT mi_empleado_id())));

alter policy "rrhh_lectura" on public.nominas
  using ((( SELECT es_gestor_rrhh()) OR (empleado_id = ( SELECT mi_empleado_id()))));

alter policy "perfiles_admin" on public.perfiles
  using (( SELECT es_admin()))
  with check (( SELECT es_admin()));

alter policy "perfiles_lectura" on public.perfiles
  using (((id = ( SELECT auth.uid())) OR ( SELECT es_miembro_activo())));

alter policy "perfiles_propio" on public.perfiles
  using ((id = ( SELECT auth.uid())))
  with check ((id = ( SELECT auth.uid())));

alter policy "perfiles_rrhh_activar" on public.perfiles
  using ((( SELECT es_gestor_rrhh()) AND (NOT activo)))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_admin" on public.plantilla_onboarding
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_lectura" on public.plantilla_onboarding
  using (( SELECT es_cuenta_activa()));

alter policy "rrhh_admin" on public.tareas_onboarding
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_lectura" on public.tareas_onboarding
  using ((( SELECT es_gestor_rrhh()) OR (empleado_id = ( SELECT mi_empleado_id()))));

alter policy "rrhh_lectura" on public.tareas_onboarding_registro
  using ((( SELECT es_gestor_rrhh()) OR (empleado_id = ( SELECT mi_empleado_id()))));

alter policy "rrhh_admin" on public.vacaciones
  using (( SELECT es_gestor_rrhh()))
  with check (( SELECT es_gestor_rrhh()));

alter policy "rrhh_cancelar_vacaciones" on public.vacaciones
  using (((empleado_id = ( SELECT mi_empleado_id())) AND (estado = 'pendiente'::estado_vacaciones)))
  with check ((empleado_id = ( SELECT mi_empleado_id())));

alter policy "rrhh_lectura" on public.vacaciones
  using ((( SELECT es_gestor_rrhh()) OR (empleado_id = ( SELECT mi_empleado_id()))));

alter policy "rrhh_pedir_vacaciones" on public.vacaciones
  with check (((empleado_id = ( SELECT mi_empleado_id())) AND ( SELECT es_cuenta_activa())));

alter policy "gastos_storage" on storage.objects
  using (((bucket_id = 'facturas-recibidas'::text) AND ( SELECT tiene_rol(VARIADIC ARRAY['admin'::text, 'administracion'::text]))))
  with check (((bucket_id = 'facturas-recibidas'::text) AND ( SELECT tiene_rol(VARIADIC ARRAY['admin'::text, 'administracion'::text]))));

alter policy "rrhh_storage_admin" on storage.objects
  using (((bucket_id = 'rrhh'::text) AND ( SELECT es_gestor_rrhh())))
  with check (((bucket_id = 'rrhh'::text) AND ( SELECT es_gestor_rrhh())));

alter policy "rrhh_storage_leer_propio" on storage.objects
  using (((bucket_id = 'rrhh'::text) AND ((storage.foldername(name))[1] = ANY (ARRAY['fotos'::text, 'nominas'::text, 'firmas'::text])) AND ((storage.foldername(name))[2] = (( SELECT mi_empleado_id()))::text)));

alter policy "rrhh_storage_subir_firma" on storage.objects
  with check (((bucket_id = 'rrhh'::text) AND ((storage.foldername(name))[1] = 'firmas'::text) AND ((storage.foldername(name))[2] = (( SELECT mi_empleado_id()))::text)));

commit;
