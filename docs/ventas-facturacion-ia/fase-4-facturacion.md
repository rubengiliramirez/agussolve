# Fase 4 · Facturación

28/10/2026 · Facturas, emisión, rectificativas y abonos, PDF con QR y comprobación de la cadena de huellas.

No hace falta ninguna migración nueva: las reglas ya estaban en la 016. Hay una dependencia nueva, `qrcode` 1.5.4 (licencia MIT), con sus tipos `@types/qrcode`.

## Archivos

**Pantallas nuevas (`crm/src/app/(panel)/facturacion/`)**

| Ruta | Qué es |
|---|---|
| `page.tsx` | **Facturas**. Arriba, cuatro indicadores que llevan a su lista:<br>· borradores por emitir;<br>· pendiente de cobro;<br>· **vencido**, marcado en rojo si hay alguna;<br>· facturado este mes frente al anterior (▲/▼ %).<br>Debajo, buscador y filtros: todas, borradores, por cobrar, vencidas, cobradas, y rectificativas y abonos. |
| `facturas/[id]/page.tsx` | **Ficha de la factura**:<br>· barra Borrador → Emitida → Cobrada;<br>· «Emitir factura» con confirmación;<br>· líneas editables solo en borrador;<br>· tarjeta **Registro** con QR, n.º de registro, huella y huella anterior, y el aviso de simulación;<br>· cobros y rectificaciones de esa factura;<br>· en «Más acciones»: vista previa del PDF y eliminar el borrador, o crear una rectificativa y anular con un abono. |
| `cadena/page.tsx` | **Registro de facturas**: recalcula la cadena cada vez que se abre y marca el eslabón roto. Solo pueden usarla admin y administración. |
| `ajustes/page.tsx` | Datos fiscales de AgusSolve (los edita el admin), series con su último número y tipos de IVA. Si los datos son los de ejemplo, avisa. |

**PDF y QR**

| Archivo | Qué hace |
|---|---|
| `lib/pdf/documento.ts` | Genera el PDF de facturas y presupuestos con pdf-lib, que ya estaba instalado:<br>· cabecera del emisor y caja del cliente;<br>· líneas con secciones y notas;<br>· IVA desglosado y causa de exención;<br>· QR y pie.<br>Si el documento es largo, añade páginas. Los borradores llevan la marca de agua «BORRADOR · SIN VALIDEZ». **Los colores se leen de `tailwind.config.ts`**. |
| `lib/pdf/cargar.ts` | Prepara los datos con la sesión del usuario. Una factura emitida usa los datos copiados al emitirla; un borrador, los actuales. |
| `app/api/facturas/[id]/pdf/route.ts` y `app/api/presupuestos/[id]/pdf/route.ts` | Devuelven el PDF. Si RLS no deja ver el documento, devuelven 404. |
| `lib/qr.ts` | Arma el texto del QR (**simulado**: datos de la factura y la palabra SIMULACION, sin URL de la AEAT, decisión DV10). Genera el SVG con `currentColor` para la pantalla. |

**Lógica y cambios en lo que ya había**

| Archivo | Cambio |
|---|---|
| `app/actions/facturacion.ts` *(nuevo)* | Crear factura, guardar borrador, líneas, emitir, eliminar borrador, rectificativa o abono, facturar pedido y datos del emisor. |
| `components/facturacion/CamposFactura.tsx` *(nuevo)* | Formulario de la factura en borrador. |
| `components/ventas/CamposLinea.tsx` y `documento.tsx` | Sirven para presupuestos y facturas. En rectificativas y abonos admiten cantidades negativas. |
| `ventas/pedidos/[id]/page.tsx` | **«Crear factura»** para admin y administración. Factura el pedido entero o un porcentaje (anticipo), y el porcentaje se propone según lo que falta. Las facturas enlazan a su ficha. |
| `ventas/presupuestos/[id]/page.tsx` | **«Descargar PDF»**. |
| `Sidebar.tsx`, `SelectorModulo.tsx`, `iconos.tsx` | Módulo Facturación (Facturas, Registro de facturas, Ajustes) y dos iconos nuevos. |

## Cómo aplicarlo

1. En `crm/`: `npm install` (instala `qrcode`), luego `npm run lint` y `npm run build`.
2. Desde la raíz: `git add .`, `git commit` y `git push`.
3. Entra como admin en Facturación → Ajustes y pon los **datos fiscales reales** antes de emitir facturas de verdad.

## Pruebas (en la app)

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Con Administración: Ventas → Pedidos → PV2026-00002 → «Crear factura». | El porcentaje propuesto es 50 (lo que falta). Se abre el borrador con la línea al 50 %. |
| 2 | «Más acciones → Vista previa del PDF». | PDF con la marca de agua «BORRADOR · SIN VALIDEZ» y sin QR. |
| 3 | «Emitir factura» → confirmar. | Recibe el siguiente número (F2026-0005 con los datos de ejemplo). Aparecen el QR, la huella y la huella anterior, y el pedido pasa a *Facturado*. |
| 4 | «Descargar PDF». | PDF con número, QR y leyenda de simulación al pie. |
| 5 | F2026-0002 (vencida) → «Más acciones → Anular con un abono» → motivo → emitir el abono. | Sale R2026-000x en negativo y F2026-0002 pasa a *Anulada*. |
| 6 | Nueva factura para una empresa sin CIF, con una línea → «Emitir factura». | «! El cliente … no tiene NIF/CIF: es obligatorio en una factura.» y la factura sigue en borrador. |
| 7 | Facturación → Registro de facturas. | «✓ Cadena correcta: N facturas comprobadas». |
| 8 | En el SQL Editor, la **prueba 2** de `supabase/pruebas/fase2_pruebas.sql` (cambia una factura a mano). | Esa factura sale rota. Fuera de la prueba, al recargar el registro vuelve a estar correcto, porque la prueba se deshace. |
| 9 | Con un Comercial: Facturación. | Ve las facturas y puede descargar el PDF, pero no tiene botones para cambiarlas. En el registro: «Solo Administración…». |
| 10 | Con el Admin: Facturación → Ajustes → «Editar datos». | Se guardan. Las facturas nuevas salen con los datos nuevos y las emitidas mantienen los que tenían. |
| 11 | Ventas → un presupuesto → «Descargar PDF». | PDF del presupuesto, con la marca de agua si está en borrador. |
| 12 | Con dos pestañas abiertas en dos borradores distintos, pulsa «Emitir factura» en las dos casi a la vez. | Reciben dos números distintos y seguidos, y el registro de facturas sigue correcto. |

Todo esto se probó en local con Postgres, PostgREST y un navegador automático, con cuentas de admin, comercial y administración. Los PDF se revisaron convertidos a imagen. Además, 12 emisiones a la vez dieron F2026-0006 a F2026-0017 seguidas y la cadena salió correcta.

**Revisión final:** a quien solo puede leer (comercial) ya no se le sugiere «Más acciones → Crear rectificativa», y en los datos de ejemplo los pedidos tienen fecha anterior a sus facturas, así que la fecha de la operación ya no sale posterior a la de la factura.

## Defensa (una frase por decisión)

- **El número lo pone la base de datos al emitir, no al crear el borrador:** así los borradores que se borran no dejan huecos en la serie.
- **Una factura emitida no se toca; se corrige con una rectificativa o un abono:** es lo que exige la normativa y lo que hace cualquier ERP (Odoo incluido).
- **El PDF se genera al pedirlo, a partir de los datos guardados:** no hay archivos que puedan quedar desfasados, y como la factura emitida no cambia, su PDF tampoco.
- **El QR lleva «SIMULACION» y ninguna URL de la AEAT:** no se puede confundir con un QR válido de Veri\*factu, que está fuera de alcance.
- **Los colores del PDF salen de `tailwind.config.ts`:** un único sitio para la paleta, también fuera de la web.
- **«Registro de facturas» recalcula la cadena cada vez que se abre:** demuestra en directo que cambiar una factura a mano se detecta.

## Diario de decisiones

- 28/10/2026 · Fase 4 (Facturación): lista con indicadores, ficha con registro (QR y huellas), emisión con confirmación, rectificativa y abono, y registro de facturas.
- 28/10/2026 · PDF propio con pdf-lib para facturas y presupuestos; colores desde los tokens de Tailwind.
- 28/10/2026 · Dependencia nueva: `qrcode` 1.5.4 (MIT). QR simulado, sin URL de la AEAT (DV10).
- 28/10/2026 · «Crear factura» en el pedido, con porcentaje para anticipos. Solo lo pueden usar admin y administración.
