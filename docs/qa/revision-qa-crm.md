# Revisión completa del CRM de AgusSolve (QA)

**Entorno:** https://agussolve-crm-sigma.vercel.app (producción en Vercel) y Supabase `phyieyzmpvzalpbdvfcy`.
**Fecha:** 4 de noviembre de 2026.
**Cuenta usada:** ruben@gmail.com (administrador). No había sesión de ningún otro rol.
**Alcance:** revisión sin corregir nada. No se ha cambiado código, configuración ni ajustes de Supabase o Vercel. En Supabase solo se han ejecutado `SELECT`. Todo lo creado lleva el prefijo «QA-» y los correos son `qa+…@example.com`.

---

## 1. Resumen

| | Resultado |
|---|---|
| Bloqueantes | **0** |
| Graves | **5** |
| Menores | **17** |
| Errores en consola | 0 en todas las pantallas visitadas |
| Errores de red reales | 0 (ver nota en §2.7) |
| Comprobaciones SQL de coherencia | 55, de las que 46 salen a 0 |
| RLS | 44 tablas de `public`, todas con RLS activo y entre 1 y 4 políticas |
| Advisors | Seguridad: 0 errores, 78 avisos y 1 sugerencia. Rendimiento: 0 errores, 14 avisos y 74 sugerencias |

El CRM funciona de principio a fin en los cinco módulos. Funcionan:

- el flujo completo presupuesto → firma pública → pedido → factura;
- la contratación desde Selección (crea la ficha, el correo y los checks);
- la conciliación bancaria con su efecto en el gasto;
- la cadena de huellas de las facturas.

Los fallos encontrados son sobre todo de **validación** y de **datos que se guardan de forma distinta a lo esperado**. Ninguno impide trabajar.

---

## 2. Funcionalidad por módulo

Leyenda: ✅ funciona · ❌ falla (ver §3) · ⚠️ funciona con observaciones · ⏸️ no probado (con motivo).

### 2.1 Acceso y navegación

| Prueba | Estado | Notas |
|---|---|---|
| Login | ⏸️ | La sesión ya estaba abierta. No se escriben contraseñas (norma tuya), así que no se probaron credenciales erróneas. |
| Cerrar sesión | ✅ | Lleva a `/login`. Una ruta privada (`/facturacion`) redirige a login. |
| Recuperar contraseña | ✅ | Un correo mal formado da «Introduce un email válido». Con `qa+recuperar@example.com` muestra un mensaje neutro que no revela si la cuenta existe. |
| Selector de módulos y menú | ✅ | Los 5 módulos y todos sus menús. |
| Resúmenes | ✅ | Las cifras cuadran con la BD (§5.3). |
| 404 de un id inexistente | ✅ | Página propia «Error 404». |
| 404 de una ruta desconocida en la raíz | ❌ | M13. |

### 2.2 Oportunidades (CRM)

| Prueba | Estado | Notas |
|---|---|---|
| Pipeline: Kanban con arrastre | ✅ | El cambio persiste al recargar. |
| Pipeline: alternativa accesible (select «Mover») | ✅ | |
| Crear oportunidad | ⚠️ | G4 y M1. |
| Ficha: editar, servicios (recalcula el valor), interacción, tarea | ✅ | |
| Empresas: crear, editar, nombre duplicado rechazado | ✅ | |
| Empresas: CIF | ❌ | M5: el CIF no se valida. Además no hay buscador en la lista y aparece «1 contactos». |
| Contactos: crear, editar, buscar, correo duplicado rechazado | ✅ | |
| Contactos: correo con formato | ❌ | M6. |
| Agenda: filtros, completar, eliminar | ⚠️ | M10. |
| Automatizaciones | ⚠️ | Se ven y se ejecutan. Correos simulados marcados como éxito (M12). |
| Informes | ⚠️ | Cifras correctas. Textos y KPI en M14. |

### 2.3 Ventas

| Prueba | Estado | Notas |
|---|---|---|
| Productos: crear, precio negativo rechazado, código duplicado rechazado, buscar, retirar | ✅ | |
| Presupuestos: crear, líneas (precio negativo rechazado, quitar con confirmación), enviar, PDF, filtros, «Solo los míos», buscar | ✅ | |
| Presupuestos: fecha pasada | ❌ | M11. |
| Firma pública: firma obligatoria, aceptar | ✅ | Crea el pedido PV2026-00004 y pasa la oportunidad a Ganado. |
| Pedidos: «Empezar el trabajo», filtros y búsqueda | ✅ | |
| Pedido → «Crear factura» | ✅ | Un porcentaje del 150 % se rechaza. Al 100 % crea un borrador enlazado con el mismo total (1.089 €). |
| Informes de ventas | ✅ | |

### 2.4 Facturación y finanzas

| Prueba | Estado | Notas |
|---|---|---|
| Facturas: lista, filtros (Todas, Borradores, Por cobrar, Vencidas, Cobradas, Rectificativas), búsqueda, KPI | ✅ | |
| «Nueva factura» manual | ✅ | El borrador se crea y luego se borra con confirmación. |
| Líneas de factura | ✅ | Cantidad 0 rechazada; añadir, editar y quitar funcionan. Los importes cuadran. |
| Emisión sin CIF | ✅ | Bloqueada. |
| Emitir una factura QA | ⏸️ | Es irreversible: consume un número legal de la serie F. |
| Cobros: vista y KPI | ✅ | No se registraron cobros: todas las facturas son reales. |
| Proveedores | ✅ | Probados: NIF duplicado («Ya hay un proveedor con ese NIF»), NIF de longitud errónea, correo malo, crear, editar y desactivar con confirmación. |
| Gastos: crear y editar | ⚠️ | Probados: vencimiento antes de la fecha, base vacía, retención negativa y número duplicado del mismo proveedor (rechazados). Pero M2, M3 y M4. |
| Gastos: marcar pagada y deshacer el pago | ✅ | |
| Lector OCR con IA | ✅ | Con una factura QA ficticia rellenó proveedor, número, fechas, concepto, base 200, IVA 42 y total 242, y adjuntó el archivo. No se guardó el gasto. Ver M9 (mensaje antiguo que no se borra). |
| Banco: importar CSV | ✅ | 2 movimientos QA. Al reimportar: «Ningún movimiento nuevo». |
| Banco: conciliar | ✅ | Propuesta automática con QA-G-001. El gasto pasa a «Pagada con el movimiento…». |
| Banco: deshacer, «No es de una factura» y «Volver a conciliar» | ⚠️ | Funcionan, con confirmación. M9 (la lista no se refresca). Ver también el incidente de §6. |
| Suscripciones: validaciones | ✅ | Precio negativo, cantidad 0, fin antes del inicio y próxima factura antes del inicio se rechazan. |
| Suscripciones: crear, consumos, pausa, cancelación | ✅ | Consumos: cantidad 0 y precio negativo rechazados; quitar con confirmación. |
| Suscripciones: «Preparar la factura» | ⚠️ | Crea un borrador correcto (10 € + 10 € de consumo + IVA = 24,20 €). G3. |
| Ajustes | ✅ | Solo vista: series F2026 con 6 emitidas y R2026 con 3, que cuadran. |
| Informes financieros y CSV | ✅ | 5 exportaciones y 4 atajos trimestrales con estado 200. Las filas cuadran con la BD. |
| Registro de facturas (cadena) | ✅ | «Cadena correcta: 9 facturas comprobadas». |

### 2.5 RRHH

| Prueba | Estado | Notas |
|---|---|---|
| Empleados: alta | ✅ | Sin cuenta. Nombre y puesto vacíos se rechazan. Genera el correo corporativo y 8 checks. |
| Empleados: correo personal con formato | ❌ | M6. |
| Ficha: editar nombre y puesto, subir foto | ✅ | La foto se ve tras recargar. |
| Fichar entrada y salida | ⏸️ | El admin no tiene ficha y no hay sesión de empleado. |
| Vacaciones: validaciones | ✅ | Probados: año cruzado, más días de los disponibles, fechas pasadas y solapamiento. |
| Vacaciones: registrar y aprobar | ⚠️ | M8 (mensaje erróneo) y M9 (la ficha no se refresca). |
| Primer día: marcar check, añadir y quitar tarea | ✅ | Contador 0/8 → 1/8. Al quitar pide confirmación. |
| Selección: candidato | ✅ | Sin CV da «Sube el CV en PDF»; un correo malo se rechaza; el CV se descarga (200, PDF). El cambio de fase va al historial. |
| Selección: «Contratar» | ✅ | Crea la ficha «QA- Candidata Prueba» con `qacandidata.prueba@agussolve.com`, el CV y 8 checks. Candidato y ficha quedan enlazados en los dos sentidos. |
| Evaluación 1–5 con comentario | ✅ | Nota vacía y comentario corto se rechazan. Una nota fuera de rango no se guarda (la BD tiene `check 1–5`). Sustituir avisa y guarda la anterior en «Versiones anteriores». |
| Evaluación de un trimestre anterior al alta | ❌ | M7. |
| Horarios | ✅ | Vista. |
| Nóminas: subir PDF | ⚠️ | Sin PDF se rechaza. El PDF se descarga. G2 (importe) y M1 (mensaje en inglés con importe negativo). |
| Nóminas: firma del trabajador | ⏸️ | Necesita la sesión del empleado. |
| «Mi espacio» | ⏸️ | Solo se ve con un rol de empleado. |

### 2.6 IA

| Prueba | Estado | Notas |
|---|---|---|
| Asistente: borradores y pendiente de cobro | ✅ | Respondió «5 borradores · 10.454,40 € · pendiente 0 €», igual que la pantalla y la BD. |
| Asistente: embudo de ventas | ❌ | G1: cifras incorrectas. |
| Asistente: datos de RRHH | ⚠️ | Responde «no dispongo de esa información». Es una limitación, pero dice la verdad. |
| Propuesta de cambio | ✅ | Propuso crear «QA- tarea propuesta por la IA». Antes de confirmar no existía. Tras «Descartar» queda «Descartada» y la tarea no se crea. |
| Copiloto en fichas | ✅ | Probado en la fase 8 y en la revisión anterior. |

### 2.7 Transversal

| Prueba | Estado | Notas |
|---|---|---|
| Consola del navegador | ✅ | Sin errores en ninguna pantalla visitada. |
| Peticiones de red | ✅ | El monitor de la extensión marcó con 503 varias peticiones (prefetch RSC y acciones de servidor). El propio navegador (Resource Timing) da **200** para esas mismas peticiones y las acciones se aplicaron. Lo atribuyo al monitor, no a la app. |
| Persistencia tras recargar | ✅ | En todo lo creado o editado. |
| Ordenación y paginación | ⚠️ | Las listas no tienen controles de orden ni de paginación. Con los volúmenes actuales todo cabe en una página. |
| Móvil a 390 px | ⏸️ | La ventana de Chrome no cambia de tamaño desde la extensión. La app (correctamente) no se deja incrustar en un iframe (`X-Frame-Options: DENY`). El navegador del espacio de trabajo no llega a Vercel por la política de red. |

---

## 3. Fallos, ordenados por gravedad

No hay **bloqueantes**.

### Graves

**G1 · El asistente da cifras del embudo que no cuadran con las pantallas**
- **Pantalla:** Asistente IA.
- **Pasos:** preguntar «¿Cuántas oportunidades abiertas hay, cuánto suman, y cuántas se han ganado con qué importe total?».
- **Esperado:** 11 abiertas por 6.000 € y 5 ganadas por 48.900 € (Pipeline, Informes y BD).
- **Obtenido:** «7 abiertas · 6.000 € · 3 ganadas · 30.900 €», presentado como dato.
- **Causa probable:** `buscar_oportunidades` devuelve como máximo 10 filas (`limit(10)` en `lib/agente/herramientas.ts`) y no existe ninguna herramienta de totales del embudo, así que el modelo suma solo esas 10.
- **Consola y red:** sin errores.

**G2 · Nóminas: un importe con formato español se guarda vacío sin avisar**
- **Pantalla:** Ficha de empleado → Subir nómina.
- **Pasos:** importe neto «1.234,56», adjuntar el PDF y guardar.
- **Esperado:** 1.234,56 €.
- **Obtenido:** la nómina se guarda con `importe_neto = NULL`, comprobado por SQL.
- **Causa:** `Number(importe.replace(',', '.'))` convierte «1.234,56» en «1.234.56», que da `NaN` y se guarda como `null`. Con «1.234» se guardaría 1,234 €.
- **Consola y red:** sin errores.

**G3 · Suscripciones: si se borra el borrador de un periodo, ese periodo no se vuelve a facturar**
- **Pantalla:** Suscripción → «Preparar la factura» y después Factura → Eliminar borrador.
- **Pasos:** suscripción QA con próxima factura el 04/11, preparar la factura y borrar el borrador.
- **Esperado:** la próxima factura vuelve al 04/11, o se avisa.
- **Obtenido:** la próxima factura queda en el **04/12/2026**. El periodo del 04/11 al 03/12 no se factura nunca. El consumo sí vuelve a «pendiente».
- **Consola y red:** sin errores.

**G4 · Las oportunidades creadas desde el CRM se registran como si vinieran de la web**
- **Pantalla:** Pipeline → Nueva oportunidad.
- **Esperado:** contacto con origen «manual», sin interacción de la web y sin correo de bienvenida de la web.
- **Obtenido:** se crean tres cosas como si fuera un lead de la web:
  - el contacto se crea con origen **«landing»**;
  - el trigger `registrar_interaccion_lead` añade la interacción «Solicitud de auditoría desde la web» (`formulario_web`);
  - se dispara la regla «Email de bienvenida al nuevo lead».
- **Riesgo:** hoy los correos están simulados. Con `RESEND_API_KEY` se enviaría al cliente un correo de la web que no ha pedido.
- **Datos afectados (SQL):** 7 contactos y 3 interacciones (§5.1, n.º 54 y 55).

**G5 · Los datos del emisor siguen siendo de ejemplo** (configuración)
- **Pantallas:** PDF de presupuestos y facturas, y página pública del presupuesto.
- **Obtenido:** «AgusSolve S.L. (datos de ejemplo)», NIF B00000000.
- **Esperado:** los datos fiscales reales antes de emitir ninguna factura de verdad.

### Menores

| # | Pantalla | Qué pasa | Esperado |
|---|---|---|---|
| M1 | Nóminas, Nueva oportunidad | Cuando valida la BD, el usuario ve el error crudo en inglés. Ejemplo: `new row for relation "nominas" violates check constraint "nominas_importe_neto_check"` con un importe de −500. | Un mensaje en castellano. |
| M2 | Gastos | Se guarda una base imponible negativa (−50 € → total −29 €). El campo no tiene `min` y el servidor no lo valida. | Rechazarla, o aceptarla solo para abonos y marcarlos como tales. |
| M3 | Gastos | Se acepta una fecha de factura en 2031. | Avisar de la fecha futura. |
| M4 | Gastos → Marcar como pagada | Se acepta una fecha de pago (01/10) anterior a la fecha de la factura (03/11). | Rechazarla o avisar. |
| M5 | Empresas | El CIF no tiene formato ni unicidad: se guardó «QA-CIF-NO-VALIDO». La lista no tiene buscador. Se lee «1 contactos». | Validar el formato y que no se repita, añadir un buscador y corregir el plural. |
| M6 | Contactos, Empleados | Saltando la validación del navegador, el servidor guarda un correo «correo-malo» (en el correo personal del empleado y en el del contacto). | Validarlo en el servidor o con un `check` en la BD, como ya se hace en candidatos y oportunidades. |
| M7 | Evaluaciones, Nóminas | Se puede evaluar un trimestre anterior al alta (T1 2026 de un alta del 04/11) y subir la nómina de un mes anterior al alta (octubre). | Limitar los periodos a partir del alta. |
| M8 | Vacaciones → Registrar | Con la fecha de fin anterior a la de inicio, el mensaje es «no hay ningún día laborable: son fin de semana o festivo». | «La fecha de fin es anterior a la de inicio». |
| M9 | Varias | Tras algunas acciones la pantalla no se refresca hasta recargar. Pasa al registrar vacaciones en la ficha, con «Volver a conciliar» en la pestaña «No son de una factura» y con un segundo consumo añadido. En los formularios queda un mensaje de error antiguo tras una acción que sí funcionó (lector OCR tras un número duplicado; evaluaciones). | Refrescar la lista y limpiar el mensaje. |
| M10 | Agenda | «Eliminar» borra la tarea sin confirmación. El KPI «Para hoy» marca 8 cuando ninguna tarea vence hoy, porque cuenta las vencidas. | Confirmar antes de borrar y separar «Hoy» de «Vencidas». |
| M11 | Presupuestos | Con una fecha pasada sale un error genérico. Cada intento fallido consume un número: faltan P2026-00008 y P2026-00009. Un presupuesto aceptado sigue mostrando la pista «Más acciones → Volver a borrador». | Mensaje claro, numerar sin huecos y ocultar esa pista. |
| M12 | Automatizaciones | Los correos simulados (falta `RESEND_API_KEY`) se registran como «éxito»: hay 6. | Un estado «simulado». |
| M13 | Rutas desconocidas en la raíz | Sale el 404 por defecto de Next, en inglés. | La misma página 404 del panel (falta un `app/not-found.tsx` raíz). |
| M14 | Informes | El texto dice «respecto a el mes pasado». El KPI «Ingresos cerrados» muestra el total histórico (48.900 €) junto a la variación mensual (−98 %). | «respecto al» y que cifra y comparación sean del mismo periodo. |
| M15 | Pedido → Factura | Una factura de un pedido admite líneas por encima del importe del pedido. Las líneas del presupuesto no se precargan con los servicios de la oportunidad. | Avisar del exceso y precargar las líneas (son observaciones de diseño). |
| M16 | Nóminas | «Subidas este mes: 0» justo después de subir una (la de octubre). Cuenta por periodo, no por fecha de subida. | Aclarar la etiqueta. |
| M17 | Asistente IA | No tiene herramientas de RRHH: no sabe cuántos empleados hay. | Opcional: una herramienta de lectura de RRHH. |

---

## 4. Roles y permisos

**No se ha probado.** Solo había sesión de administrador, y crear una cuenta de otro rol obligaría a usar una contraseña temporal. Tu norma es que no escriba contraseñas y que te pida entrar a ti, y la revisión debía hacerse sin pedirte confirmación.

Por código y BD sí se ve:

- las acciones comprueban el rol (`sesionFinanzas().puedeEditar`, `sesionRrhh().admin`, `SOLO_RRHH`, `SOLO_ADMIN_COMERCIAL`);
- las 44 tablas tienen RLS con políticas por rol.

Para cerrarlo hay que entrar como empleado, comercial, administración y rrhh, y repetir «Mi espacio», fichar, firmar la nómina y los accesos a cada módulo.

---

## 5. Coherencia de la base de datos (solo SELECT)

Las consultas están en el anexo A. Las comprobaciones que dan **0 filas** (todo correcto) son:

- **Facturas:**
  - total = base + cuota;
  - base y cuota = suma de líneas;
  - cobrado = suma de cobros;
  - ninguna cobrada de más;
  - ninguna vencida sin cobrar;
  - ningún cobro en borradores ni en facturas anuladas;
  - todas las emitidas tienen vencimiento y ninguno es anterior a la expedición;
  - sin huecos ni repeticiones en la numeración F y R.
- **Presupuestos y pedidos:**
  - total = base + cuota = líneas;
  - todo presupuesto aceptado tiene pedido;
  - todo pedido viene de un presupuesto aceptado;
  - el pedido coincide con su presupuesto en importe y cliente;
  - el facturado del pedido = facturas emitidas;
  - ningún pedido tiene facturas por encima de su total;
  - las facturas tienen el mismo cliente que su pedido;
  - la empresa del presupuesto es la de su oportunidad.
- **RRHH:**
  - todo candidato contratado tiene ficha, enlazada en los dos sentidos;
  - todo empleado activo tiene correo corporativo y tareas del primer día;
  - ningún fichaje tiene la salida antes de la entrada ni dura más de 16 h;
  - no hay vacaciones solapadas;
  - no hay evaluaciones fuera de 1–5 ni duplicadas en un trimestre;
  - todas las nóminas tienen PDF en Storage, y las firmadas tienen firma y PDF firmado;
  - ninguna nómina está firmada antes de subirse.
- **Duplicados:** sin correos repetidos en empleados ni en contactos, sin CIF repetidos en empresas, sin NIF repetidos en proveedores y sin números de factura repetidos.
- **Otros:**
  - ningún correo de contacto ni personal de empleado es inválido (los míos los dejé corregidos);
  - los gastos cuadran (total = base + IVA − retención) y no hay ninguno negativo, con fecha futura ni pagado antes de su fecha (los míos los devolví a valores válidos);
  - no hay consumos que apunten a facturas inexistentes;
  - no hay movimientos conciliados sin documento;
  - **todas las tablas de `public` tienen RLS y al menos una política** (44 tablas, de 1 a 4 políticas).

### 5.1 Incoherencias encontradas

| # | Comprobación | Filas | Ejemplo | Comentario |
|---|---|---|---|---|
| 7 | Borradores de factura sin líneas | 1 | `5ebc8055…`, Clínica Delicias, 0,00 € | Borrador vacío olvidado. |
| 19 | Oportunidades ganadas sin presupuesto aceptado | 2 | «Auditoría cloud · Finova Tech S.L.» (18.000 €) y «Auditoría cloud · Nexus Logistics Corp» (0 €) | Ganadas a mano. Suman en Informes sin pedido ni factura. |
| 27 | Fichajes abiertos de días pasados | 1 | Ruben, entrada el 16/10/2026 08:57 | Jornada sin cerrar desde hace 19 días. El Resumen ya lo avisa. |
| 30 | Vacaciones pendientes cuyo inicio ya pasó | 1 | Agustin, del 16/10 al 31/10 (11 días) | Pendiente de aprobar con las fechas ya pasadas. |
| 33 | Evaluaciones de trimestres anteriores al alta | 2 | Pablo T1 2026 (alta el 16/10/2026) y la QA | Ver M7. |
| 37 | Nóminas de meses anteriores al alta | 1 | QA- Empleado, 10/2026 | Creada en la prueba de M7. |
| 43 | Empresas con CIF de formato no válido | 2 | DrugDealer = `B1234567` (8 caracteres) y `QA-CIF-NO-VALIDO` | Ver M5. |
| — | Empresas sin CIF | 14 | — | No se les puede emitir factura. |
| 54 | Contactos de oportunidades del CRM marcados como «landing» | 7 | l.valenzuela@finova.tech, j.ortega@nexuslog.com, c.mendoza@iberiaretail.com… | Ver G4. |
| 55 | Interacciones «formulario_web» de oportunidades creadas en el CRM | 3 | Logística Cierzo S.A. | Ver G4. |
| — | Huecos en la numeración de presupuestos | 2 | Faltan P2026-00008 y P2026-00009 | Ver M11. |
| — | Plantilla del primer día con tareas de prueba activas | 2 | «Prueba» y «Prueba 2» | Se copian a cada empleado nuevo. |
| — | Movimiento de banco que nombra una factura anulada | 1 | «TRANSF PANADERIA EL PILAR FRA F2026-0002», 968 € (F2026-0002 está anulada) | Sin propuesta de conciliación. Hay que decidir qué es. |

### 5.2 Huérfanos

Casi todas las relaciones tienen clave ajena. Las dos que se crean después (`facturas.suscripcion_id` y `empleados.candidato_id`) también la tienen. Por eso los huérfanos se buscaron en lo que no tiene FK:

- rutas de Storage de las nóminas: 0;
- texto de empresa de la oportunidad frente a su ficha: 0;
- consumos frente a facturas: 0.

### 5.3 Recuentos de la BD frente a las pantallas

| Dato | BD | Pantalla | ¿Cuadra? |
|---|---|---|---|
| Oportunidades abiertas | 11 · 6.000 € | Pipeline e Informes: 11 · 6.000 € | ✅ (el asistente dijo 7, G1) |
| Ganadas | 5 · 48.900 € | Informes: 5 · 48.900 € | ✅ |
| Perdidas | 2 · 12.000 € | Informes: 2 · 12.000 € | ✅ |
| Borradores de factura | 5 · 10.454,40 € (antes de la limpieza) | KPI: 5. Asistente: 10.454,40 € | ✅ |
| Facturas emitidas | 9 (6 F + 3 R) | Cadena 9, Ajustes 6 + 3, CSV 2 + 7 | ✅ |
| Ventas de 2026 sin IVA | 28.200 € | Informes financieros: 28.200 € (12.800 en 3T + 15.400 en 4T) | ✅ |
| Pendiente de cobro | 0 | Facturas y Cobros: 0,00 € | ✅ |
| Gastos por revisar | 3 | Gastos: 3 | ✅ |
| Movimientos por conciliar | 9 (7 reales + 2 QA) | Banco: 7 antes de importar los QA | ✅ |
| Suscripciones activas | 3 (+1 QA cancelada) | 3 | ✅ |
| Empleados activos | 8 (6 + 2 QA) | Resumen: 6 antes de las altas QA | ✅ |
| Vacaciones por aprobar | 1 | Resumen: 1 | ✅ |
| Evaluaciones T4 2026 | 2 · media 2,5 | Evaluaciones: 2/8 · 2,5 | ✅ |
| Tareas pendientes | 9 | Agenda: 9 | ✅ |
| Series | F2026: 6 · R2026: 3 | Ajustes: 6 y 3 | ✅ |

---

## 6. Incidente durante la prueba (dato real tocado y restaurado)

En **Banco → Por conciliar**, la lista se reordenó tras conciliar el movimiento QA. Mi clic siguiente cayó en «No es de una factura» del movimiento **real** «TRANSF PANADERIA EL PILAR FRA F2026-0002» (968 €, ref. TR-003). Lo vi en la pantalla siguiente y lo devolví al momento con «Volver a conciliar».

La acción `marcarMovimiento` solo cambia la columna `estado` (`pendiente` → `ignorado` → `pendiente`), así que el movimiento está **exactamente como antes**. A partir de ahí hice las acciones del banco buscando la fila QA por su texto, no por coordenadas.

---

## 7. Advisors de Supabase

**Seguridad: 0 errores, 78 avisos y 1 sugerencia.**

| Aviso | N.º | Comentario |
|---|---|---|
| Function Search Path Mutable | 28 | Funciones sin `set search_path` (`set_fecha_actualizacion`, `fichar`, `contratar_candidato`, `privado.hoy`…). Se corrige añadiendo `set search_path = ''` (o `public`). |
| Public Can Execute SECURITY DEFINER Function | 17 | Algunas son públicas a propósito (`aceptar_presupuesto`, `presupuesto_publico`, `rechazar_presupuesto`, `webhook_lead_*` con secreto). Otras son funciones de trigger (`recalcular_factura`, `actualizar_importe_cobrado`…) a las que conviene quitar `EXECUTE` a `anon`. |
| Signed-In Users Can Execute SECURITY DEFINER Function | 32 | Lo mismo para `authenticated`. Hay que revisar cuáles deben poder llamarse por RPC. |
| Leaked Password Protection Disabled | 1 | Activarlo en Auth. Es un ajuste: no lo he tocado. |
| Info: RLS Enabled No Policy | 1 | `privado.ajustes`. Está en el esquema privado, sin acceso desde la API. Es correcto. |

**Rendimiento: 0 errores, 14 avisos y 74 sugerencias.**

| Aviso | N.º | Comentario |
|---|---|---|
| Multiple Permissive Policies | 14 | Los mismos 14 de antes: empleados, evaluaciones, festivos, fichajes ×3, nóminas ×2, perfiles, plantilla_onboarding, tareas_onboarding y vacaciones ×2. Se resuelven fusionando las políticas de cada acción. |
| Unindexed foreign keys / Unused Index | 74 | Han bajado de 84 a 74 tras la migración de índices. «Unused» incluye los índices recién creados que aún no han tenido uso. |

---

## 8. Limpieza

**Borrados desde el CRM:**

- 3 borradores de factura QA:
  - el manual, de «QA- Empresa Formulario»;
  - el de la suscripción QA;
  - el del pedido PV2026-00004;
- sus líneas;
- los consumos QA A y B;
- la tarea automática «Llamada de primer contacto» de la oportunidad QA;
- la tarea «QA- tarea extra» de la ficha QA;
- las tareas QA de la agenda.

**No se pueden borrar desde el CRM** (no existe la opción). Siguen ahí, identificables por «QA-» o por `qa+…@example.com`:

| Módulo | Registros |
|---|---|
| Oportunidades | Empresas «QA- Empresa Prueba S.L.» y «QA- Empresa Formulario». Sus contactos. Oportunidad «QA- Oportunidad de prueba (editada)», en Ganado, con su servicio, interacciones y registro de automatizaciones (incluido el correo de bienvenida simulado). La plantilla de mensaje QA. |
| Ventas | Producto QA-001 (retirado). Presupuesto P2026-00010 (aceptado, con su firma). Pedido PV2026-00004 (en curso). |
| Facturación | Proveedor «QA- Proveedor Prueba» (inactivo). Gasto QA-G-001 (121 €, pendiente de pago). Movimientos QA-REF-1 y QA-REF-2 y el lote `qa-extracto.csv`. Suscripción QA (cancelada). La imagen QA del lector OCR en Storage (`ocr/…jpg`, bucket de gastos). |
| RRHH | Fichas «QA- Empleado Prueba» y «QA- Candidata Prueba» (activas: se pueden pasar a **De baja** desde la ficha, yo ya había cerrado sesión). Candidato QA (contratado) y su CV. Foto QA. Vacaciones QA del 14 al 15 de diciembre (aprobadas). Evaluaciones QA (T4 4/5 con su versión anterior, y T1 3/5). Nómina QA de octubre (PDF, sin firmar, importe vacío por G2). Tareas del primer día de las dos fichas. |
| IA | La conversación del asistente del 04/11 a las 09:59 (3 preguntas y una propuesta descartada) y su registro. |

**Efecto en las cifras:** mientras sigan, los datos QA cuentan en los informes y resúmenes:

- 2 empleados activos más;
- 100 € de gasto en «Gastos por categoría → QA- Pruebas»;
- 5 ganadas en vez de 4;
- 2 movimientos por conciliar;
- 1 nómina sin firmar.

---

## 9. Lo que no se ha podido probar

| Qué | Por qué |
|---|---|
| Roles distintos de admin, «Mi espacio», fichar, firmar nóminas | No había sesión de esos roles y crear una exigía usar contraseñas (norma tuya). |
| Login con credenciales | No escribo contraseñas. |
| Recepción del correo de recuperación | Se envió a `qa+recuperar@example.com`, que no recibe correo. Solo se comprobó el envío y el mensaje. |
| Diseño móvil a 390 px | La ventana de Chrome no cambia de tamaño desde la extensión, la app impide el iframe y el entorno de pruebas no llega a Vercel. |
| Emitir facturas, registrar cobros, «Preparar recordatorios», «Facturar periodos pendientes» con datos reales, activar o desactivar reglas, editar ajustes y datos del emisor | Son irreversibles (numeración legal) o actúan sobre registros reales. |
| Guardar un gasto leído por OCR | Habría creado otro registro que no se puede borrar. La lectura y el relleno sí se probaron. |
| Ordenación y paginación | Las pantallas no tienen esos controles. |

Tras la revisión la sesión del CRM quedó cerrada: hay que volver a entrar.

---

## Anexo A · Consultas SQL (solo lectura)

La consulta completa de las 55 comprobaciones está en `qa_coherencia.sql`, junto a este informe. Ejemplos de las que dieron filas:

```sql
-- Fichajes abiertos de días pasados
select e.nombre, f.entrada from public.fichajes f join public.empleados e on e.id = f.empleado_id
where f.salida is null and (f.entrada at time zone 'Europe/Madrid')::date < (now() at time zone 'Europe/Madrid')::date;

-- Contactos de oportunidades creadas en el CRM con origen «landing»
select c.email from public.contactos c join public.oportunidades o on o.contacto_id = c.id
where o.origen = 'crm' and c.origen = 'landing';

-- Empresas con CIF de formato no válido
select nombre, cif from public.empresas
where coalesce(cif, '') <> '' and upper(cif) !~ '^[A-Z0-9][0-9]{7}[A-Z0-9]$';

-- Tablas sin RLS o sin políticas
select c.relname, c.relrowsecurity,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as politicas
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';
```
