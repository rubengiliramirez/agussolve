# Fase 5 · Cobros, banco, suscripciones y gastos

29/10/2026 · Cobros a mano y desde el banco, recordatorios de las facturas vencidas, importación y conciliación del extracto, suscripciones con consumos, y gastos con proveedores. Incluye también los arreglos visuales de la fase 4.

No hace falta ninguna migración nueva: las tablas y las reglas ya estaban en la 016. Tampoco hay dependencias nuevas.

## Archivos

**Pantallas nuevas (`crm/src/app/(panel)/facturacion/`)**

| Ruta | Qué es |
|---|---|
| `cobros/page.tsx` | **Cobros y recobro**. Arriba, cuatro indicadores: pendiente de cobro, vencido, cobrado este mes y recordatorios por enviar.<br>Debajo, tres bloques:<br>· recordatorios preparados, con «Preparar correo», «Marcar como enviado» y «Descartar»;<br>· facturas vencidas, con el último aviso y el nivel que toca;<br>· últimos cobros.<br>El botón «Preparar recordatorios» aplica la regla de los niveles: 1 desde el día 1, 2 desde el día 15 y 3 desde el día 30. |
| `banco/page.tsx` | **Banco**. «Importar extracto» lee un CSV. Si el mismo archivo se importa dos veces, los movimientos repetidos se saltan.<br>Cada movimiento propone su pareja: la factura con el mismo importe (mejor si el concepto trae su número) o el gasto del proveedor con el mismo total.<br>Otras opciones por movimiento: «Elegir…» para conciliarlo a mano, «No es de una factura» para comisiones y nóminas, y «Deshacer» en los conciliados. |
| `suscripciones/page.tsx` y `suscripciones/[id]/page.tsx` | **Suscripciones**. Indicadores: activas, ingreso recurrente al mes, periodos por facturar hoy y próximos 30 días.<br>«Facturar periodos pendientes» crea **borradores**, no facturas emitidas.<br>En la ficha: consumos extra, pausar, reanudar o cancelar, y las facturas de la suscripción. |
| `gastos/page.tsx` y `gastos/[id]/page.tsx` | **Gastos** (facturas de proveedores). Indicadores: por pagar, vencido, por revisar y gasto del mes.<br>En el alta, el total se calcula solo (base + IVA − retención) y el PDF o la foto se sube al almacenamiento privado.<br>En la ficha: revisar, marcar como pagada o deshacer el pago. |
| `proveedores/page.tsx` | **Proveedores**. Alta, edición y activar o desactivar. Un proveedor no se borra porque tiene facturas. |

**Lógica nueva**

| Archivo | Qué hace |
|---|---|
| `app/actions/finanzas.ts` | Acciones de cobros, recordatorios, banco (importar, conciliar, deshacer, ignorar), suscripciones, consumos, gastos y proveedores. |
| `lib/finanzas.ts` | Funciones puras:<br>· leer el CSV del banco (fechas españolas, «1.234,56», comillas, «;» o «,»);<br>· huella de cada fila;<br>· nivel y texto de los recordatorios;<br>· cuota mensual;<br>· estado de un gasto;<br>· etiquetas con símbolo. |
| `lib/errores.ts` | Traduce los errores de Supabase a frases del trabajo diario. |
| `app/api/gastos/[id]/archivo/route.ts` | Abre el archivo de un gasto con un enlace firmado de un minuto. El bucket es privado. |
| `components/facturacion/` | `Indicador.tsx` (tarjetas, filtros y aviso de simulación compartidos), `CamposSuscripcion.tsx` y `CamposGasto.tsx`. |
| `components/MenuAcciones.tsx` | Menú «Más acciones» reutilizable. |
| `public/ejemplos/extracto-banco-ejemplo.csv` | Extracto de ejemplo para probar la importación. |

**Cambios en lo que ya había**

| Archivo | Cambio |
|---|---|
| `facturacion/facturas/[id]/page.tsx` | En la tarjeta de cobro, «Registrar cobro» (o «Registrar devolución» en un abono) y «Quitar» en los cobros que no vienen del banco.<br>Tarjeta nueva de recordatorios, con «Preparar recordatorio» si la factura está vencida.<br>El botón dice «Emitir abono» o «Emitir rectificativa» según el tipo. |
| `components/ventas/acciones-cliente.tsx` | La confirmación del botón principal sale en un cuadro flotante, así la página no salta.<br>Dentro de «Más acciones», los botones ocupan todo el ancho.<br>La respuesta enseña el aviso y el enlace si los hay. |
| `components/FormularioModal.tsx` | El modal se dibuja fuera del menú y lo cierra al abrirse, así el menú ya no se queda detrás. |
| `facturacion/page.tsx`, `ventas/pedidos/[id]`, `ventas/presupuestos/[id]` | Usan `MenuAcciones` e `Indicador`. Los textos ponen bien el plural («1 factura»). |
| `app/actions/facturacion.ts` | «Eliminar borrador» ya no redirige desde el servidor: lleva a Facturas el propio botón. |
| `Sidebar.tsx` | Facturación tiene 8 secciones. Banco, Gastos y Proveedores solo las ven admin y administración.<br>Las secciones usan el prefetch automático, que precarga solo el esqueleto. |
| `iconos.tsx`, `SubidaArchivo.tsx` (prop `bucket`), `formato.ts` (`plural`), `types/database.ts` (vista de sugerencias) | Piezas pequeñas para lo anterior. |

## Cómo aplicarlo

1. En `crm/`: `npm run lint` y `npm run build`. No hay dependencias nuevas.
2. Desde la raíz: `git add .`, `git commit -m "Fase 5: cobros y finanzas"` y `git push`.
3. No hay migraciones nuevas.

## Pruebas (las hace Claude en Vercel con Chrome; tú inicias sesión)

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Una factura emitida → «Más acciones» → «Anular con un abono». | El menú se cierra y el modal queda delante. |
| 2 | En el borrador del abono, pulsar «Emitir abono». | La pregunta sale en un cuadro flotante y el título no se mueve. |
| 3 | «Más acciones» en un borrador. | «Vista previa del PDF» y «Eliminar borrador» ocupan el mismo ancho. |
| 4 | Facturación → Cobros y recobro → «Preparar recordatorios». | Prepara el aviso de cada factura vencida o dice que ya lo tienen. «Preparar correo» abre el correo con el texto y «Marcar como enviado» lo quita de la lista. |
| 5 | En una factura pendiente: «Registrar cobro» con un importe menor que lo pendiente. | Pasa a «Cobro parcial», el cobro sale en la tarjeta y «Quitar» lo deshace. |
| 6 | «Registrar cobro» por más de lo pendiente. | «Quedan X € por cobrar en F…: no se puede registrar Y €.» |
| 7 | Banco → «Importar extracto» con `extracto-banco-ejemplo.csv` (el botón del propio modal lo descarga). Importarlo otra vez. | La primera vez: «✓ 5 movimientos importados». La segunda: «Ningún movimiento nuevo…». |
| 8 | En «Por conciliar», pulsar «Conciliar con F…» en un ingreso y «Conciliar con A-118» en un pago. | La factura queda cobrada y el gasto pagado. Los dos salen en «Conciliados». |
| 9 | «Conciliados» → «Deshacer». | Se quita el cobro o el pago y el movimiento vuelve a «Por conciliar». |
| 10 | «No es de una factura» en una comisión. | Pasa a esa pestaña y se puede recuperar. |
| 11 | Suscripciones → «Nueva suscripción» → ficha → «Añadir consumo» → «Facturar periodos pendientes». | Se crea un borrador con la cuota y el consumo, y la próxima factura avanza un periodo. |
| 12 | Proveedores → «Nuevo proveedor». Gastos → «Registrar gasto» con base 300, «21 %» y retención 45. | El total es 318,00 €. En la ficha se puede marcar como pagada. |
| 13 | Con un comercial: Facturación. | No ve Banco, Gastos ni Proveedores. Cobros y Suscripciones, solo para leer. |

En local se probó todo con Postgres, PostgREST y un navegador automático, con cuentas de administración y de comercial. También se probaron las funciones de `lib/finanzas.ts` con casos sueltos: importes, fechas, comillas en el CSV y niveles.

## Resultado de las pruebas en Vercel (29/10/2026)

Claude las hizo en `agussolve-crm.vercel.app` con Chrome y la cuenta de admin.

- **Correctas:**
  - 1 a 3: el menú se cierra; el título se queda en el mismo sitio (132 px antes y después); los botones del menú miden 288 px los dos.
  - 5 y 6: cobro de 100 € → «Cobro parcial»; con 20.000 € sale el aviso; «Quitar» lo deshace.
  - 7: «✓ 5 movimientos importados» y luego «Ningún movimiento nuevo».
  - 8 a 10: F2026-0005 y A-118 conciliadas, deshacer y volver a conciliar, comisión marcada como «No es de una factura».
  - 11: suscripción de prueba con un consumo → borrador de 1.234,20 €.
  - 12: proveedor de prueba y gasto AE-77 de 318,00 €, con el PDF subido al bucket privado; se abre con el enlace firmado y se marca como pagado.
- **Pendiente:** la 13 necesita una cuenta comercial. En local sí se probó.
- **Fallo encontrado y arreglado:** el recordatorio de F2026-0002 seguía «por enviar» aunque esa factura ya estaba anulada. Ahora:
  - los recordatorios de facturas cobradas o anuladas salen aparte («ya no hace falta») y solo se pueden descartar;
  - «Preparar recordatorios» los descarta solo.
- **Detalle arreglado:** la etiqueta «Precio por periodo (€)» ocupaba dos líneas. Ahora es «Precio (€)», con la nota «Por periodo, sin IVA».
- **Datos de prueba que quedan en la base de datos:**
  - 5 movimientos del extracto de ejemplo;
  - la suscripción de Logística Cierzo, con su borrador;
  - el proveedor «Asesoría Ebro (prueba)» y su gasto AE-77.

## Defensa (una frase por decisión)

- **El CRM no envía recordatorios: los prepara y la persona los envía desde su correo (DV8).** Así no hay SMTP, que está fuera de alcance, y nadie recibe un aviso sin que alguien lo haya leído antes.
- **Niveles de recobro por días de retraso (1, 15 y 30), sin apilar avisos.** Es la escalera habitual de cualquier departamento de cobros y evita mandar dos correos a la vez.
- **El extracto entra por CSV con una huella por fila.** No hace falta Open Banking, que está fuera de alcance, e importar dos veces el mismo archivo no duplica nada.
- **El CRM propone la pareja y la persona confirma.** Conciliar mal un cobro es peor que tardar un clic, y todo se puede deshacer.
- **Las suscripciones crean borradores, no facturas emitidas (DV7).** Una factura emitida ya no se puede tocar, así que primero se revisa.
- **Los proveedores no se borran, se desactivan.** Sus facturas tienen que seguir apuntando a ellos.
- **El archivo del gasto va a un bucket privado y se abre con un enlace firmado de un minuto.** Una factura de proveedor tiene datos que no deben quedar públicos.
- **Las reglas importantes están en la base de datos.** No cobrar de más, no tocar un cobro conciliado y que un pago cuadre con su factura se cumplen aunque alguien se salte la pantalla.

## Diario de decisiones

- 29/10/2026 · Fase 5: Cobros y recobro, Banco (importar CSV y conciliar), Suscripciones con consumos, Gastos y Proveedores.
- 29/10/2026 · Recordatorios en tres niveles (días 1, 15 y 30). Se preparan en el CRM y se envían desde el correo de quien los revisa (DV8).
- 29/10/2026 · Extracto bancario por CSV con huella por fila. La conciliación la propone el CRM y la confirma una persona.
- 29/10/2026 · Arreglos de la fase 4: «Emitir abono», confirmación flotante, el menú se cierra al abrir un modal y botones del menú a todo el ancho.
- 29/10/2026 · Menú lateral con prefetch automático: con 8 secciones, el prefetch completo pedía los datos de todas en cada visita.
