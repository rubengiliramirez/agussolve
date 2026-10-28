# Fase 2 · Migraciones, permisos y datos de ejemplo

28/10/2026 · Ventas, Facturación y finanzas, y Asistente IA. Aún no hay pantallas nuevas (son de la fase 3 en adelante).

## Archivos

**Base de datos (`supabase/`)**

| Archivo | Qué hace |
|---|---|
| `migrations/20261028100000_roles_y_permisos.sql` | **014.** Añade los roles `administracion` y `rrhh` y las funciones `mi_rol()`, `tiene_rol()` y `es_gestor_rrhh()`. Rehace las políticas del CRM con la matriz de la fase 1. RRHH pasan a gestionarlo el admin y el rol `rrhh`, y RRHH puede dar acceso a cuentas nuevas solo como «empleado». |
| `migrations/20261028110000_ventas.sql` | **015.** `tipos_impuesto`; `servicios` ampliada (en pantalla, «Productos»); datos de facturación en `empresas`; `presupuestos`, `presupuesto_lineas`, `aceptaciones` y `pedidos_venta`.<br>Reglas: totales calculados, edición solo en borrador, aceptación pública e interna que crean el pedido y ganan la oportunidad.<br>Vistas `vista_presupuestos` y `vista_pedidos`. |
| `migrations/20261028120000_facturacion.sql` | **016.** `datos_emisor`, series, `facturas` y sus líneas, suscripciones, consumos, cobros, banco, recordatorios, proveedores y facturas recibidas (con su bucket privado).<br>Funciones: `emitir_factura`, `comprobar_cadena`, `crear_rectificativa`, `facturar_pedido`, `facturar_suscripciones` y la conciliación.<br>Vistas `vista_facturas` y `vista_sugerencias_conciliacion`. |
| `migrations/20261028130000_agente.sql` | **017.** Conversaciones y mensajes, `agente_registros` (solo admite inserciones; propuesta → confirmación → ejecución), `correos_entrantes`, `puntuaciones_lead` y `vista_puntuacion_actual`. |
| `seed/datos_ejemplo_ventas_facturacion.sql` | Datos de ejemplo **opcionales**: 4 clientes, 6 presupuestos, 2 pedidos, 5 facturas emitidas, 1 suscripción, 10 movimientos de banco, 3 facturas recibidas, 1 correo y 1 puntuación. |
| `pruebas/fase2_pruebas.sql` | Seis pruebas para el SQL Editor. Todas terminan en `rollback`. |

**CRM (`crm/`)**

| Archivo | Qué hace |
|---|---|
| `src/lib/roles.ts` *(nuevo)* | Qué roles abren cada módulo y la etiqueta de cada rol. Es la misma matriz que aplica RLS. |
| `src/lib/supabase/middleware.ts` | Cada rol abre solo sus módulos. Antes solo había una regla para el rol `empleado`. |
| `src/lib/sesion.ts` | `tieneRol()`, `esGestorRrhh()` y el texto `SOLO_RRHH`. |
| `src/lib/rrhh.ts`, `src/app/actions/rrhh.ts` | RRHH lo gestionan admin y rrhh. RRHH solo crea cuentas de «empleado» y solo restablece la contraseña de esas cuentas. |
| `src/app/actions/crm.ts`, `(panel)/catalogo/page.tsx` | El catálogo lo editan admin y administración. |
| `src/app/(panel)/layout.tsx`, `components/Sidebar.tsx`, `components/SelectorModulo.tsx` | El menú y el selector dependen del rol. Con un solo módulo, el selector no aparece. |
| `components/GestionMiembro.tsx`, `(panel)/perfil/page.tsx` | Los cinco roles, con su nombre en español. |
| `src/lib/formato.ts` | `importe()` → «1.850,00 €» y `fecha()` → «14/10/2026», para documentos. |
| `src/types/ventas.ts`, `facturacion.ts`, `agente.ts` *(nuevos)*, `types/database.ts` | Tipos de las tablas, vistas y funciones nuevas. Los tonos de estado salen solo de tokens. |
| `eslint.config.mjs` *(nuevo)*, `package.json` | Linter: `npm run lint` (ESLint 9 con las reglas de Next). |
| `src/app/(panel)/error.tsx` | Único aviso del linter: `<a>` cambiado por `<Link>`. |

## Cómo aplicarlo

1. En el SQL Editor de Supabase, ejecuta **una a una y en orden** las migraciones 014, 015, 016 y 017. Cada una termina con una consulta de comprobación.
2. Opcional: ejecuta `seed/datos_ejemplo_ventas_facturacion.sql`. Las facturas emitidas no se pueden borrar, así que los datos de ejemplo ocupan los primeros números de F2026 y R2026.
3. En `crm/`, ejecuta `npm install`, luego `npm run lint` y después `npm run build`.

## Pruebas

| # | Prueba | Resultado esperado |
|---|---|---|
| 1 | Bloque 1 de `fase2_pruebas.sql` | 5 facturas: *cobrada*, *vencida*, *anulada*, *abono* y *parcial*. La cadena sale correcta en todas. |
| 2 | Bloque 2 (se toca a mano el total de una factura emitida) | «Comprobar cadena» marca esa factura: «Los datos no coinciden con su huella». |
| 3 | Bloque 3 | Una factura emitida no se puede modificar ni borrar. |
| 4 | Bloque 4 (como `anon`, solo con el enlace) | Se crea el pedido PV2026-000xx automáticamente y el presupuesto queda *aceptado*. |
| 5 | Bloque 5 (con el correo de un comercial) | Fichas y nóminas: solo las suyas. Banco y proveedores: 0. |
| 6 | Bloque 6 | «Esta escritura no se ha confirmado: el agente no puede ejecutarla.» |
| 7 | En la app, cambia a alguien a *RRHH* en Perfil → Equipo y entra con esa cuenta | Va directo a RRHH y ve todo el equipo. Si abre `/pipeline`, vuelve a `/rrhh`. |
| 8 | En la app, entra con una cuenta de *Administración* | Ve Oportunidades (para consultar) y puede editar el Catálogo. |
| 9 | `npm run lint` y `npm run build` | Sin errores. |

La emisión simultánea se probó en local con 30 sesiones a la vez: dieron 30 números distintos y seguidos, y la cadena salió correcta. En la fase 4 se podrá repetir desde dos pestañas.

## Defensa (una frase por decisión)

- **Roles en la base de datos:** RLS decide con `tiene_rol()`. El menú solo esconde lo que de todas formas no se podría ver.
- **Totales calculados en la BD:** una línea mal sumada en el navegador no puede llegar a una factura.
- **Contador con bloqueo para facturas y secuencia para presupuestos:** la ley exige numeración correlativa en facturas, no en presupuestos.
- **Huella encadenada en una sola transacción:** número, fecha, importe y huella anterior quedan sellados juntos. Cualquier cambio posterior se detecta.
- **Copia de emisor y receptor en la factura:** corregir la ficha de un cliente no altera facturas ya emitidas.
- **Estados calculados en vistas:** «vencida» o «caducado» nunca se desfasan y no hace falta ninguna tarea programada.
- **Aceptación pública por RPC con `anon`:** el cliente solo puede leer y aceptar su presupuesto con el token. No hace falta la clave de servicio.
- **Registro del agente que solo admite inserciones, con confirmación obligatoria:** ni el propio agente puede saltarse el clic del usuario ni borrar su rastro.

## Diario de decisiones

- 28/10/2026 · Fase 1 aprobada con todo lo recomendado (DV1–DV16). Las capturas de Odoo añaden secciones y notas en las líneas, condiciones de pago, fecha de entrega y estado de facturación del pedido.
- 28/10/2026 · Roles `administracion` y `rrhh` con la matriz de la fase 1. RRHH solo da acceso de «empleado».
- 28/10/2026 · Facturas: contador con bloqueo, huella SHA-256 encadenada y `num_registro`. Las emitidas no se tocan.
- 28/10/2026 · Aceptación pública por RPC con el rol `anon` y firma SVG en la tabla, sin clave de servicio.
- 28/10/2026 · Registro del agente con solo inserciones: propuesta → confirmación (RPC) → ejecución.
- 28/10/2026 · Linter: ESLint 9 con configuración plana y las reglas de Next.
