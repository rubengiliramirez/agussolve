# Fase 3 · Módulo de Ventas

28/10/2026 · Presupuestos, pedidos, productos y enlace público para que el cliente acepte.

## Archivos

**Base de datos**

| Archivo | Qué hace |
|---|---|
| `supabase/migrations/20261028140000_presupuesto_publico_emisor.sql` | **018.** El enlace público también enseña los datos de AgusSolve (quién emite) y la dirección del cliente. Solo cambia la función `presupuesto_publico()`. |

**Pantallas nuevas (`crm/src/app/`)**

| Ruta | Qué es |
|---|---|
| `(panel)/ventas/page.tsx` | **Presupuestos**, el inicio de Ventas. Arriba, cuatro avisos que llevan a su lista: por enviar, esperando al cliente, caducados y pedidos a facturar. Debajo, buscador, «Solo los míos», filtros por estado y la tabla. |
| `(panel)/ventas/presupuestos/[id]/page.tsx` | **Ficha del presupuesto**, inspirada en la de Odoo:<br>· barra Borrador → Enviado → Aceptado;<br>· un solo botón principal según el estado, y «Más acciones» para el resto;<br>· líneas con secciones y notas, e IVA desglosado;<br>· enlace para el cliente;<br>· aceptación con la firma;<br>· actividad (notas y tareas). |
| `(panel)/ventas/pedidos/page.tsx` y `[id]/page.tsx` | **Pedidos**: estado (Confirmado → En curso → Completado), estado de facturación y facturas del pedido. |
| `(panel)/ventas/productos/page.tsx` | **Productos**: el catálogo con código, tipo, unidad, precio, IVA y periodicidad. `/catalogo` ahora redirige aquí. |
| `presupuesto/[token]/page.tsx` | **Página del cliente**, sin cuenta: ve el presupuesto y lo acepta firmando, o lo rechaza indicando el motivo. Se puede imprimir o guardar en PDF y en el móvil las líneas salen en tarjetas. No enlaza al CRM. |

**Lógica y componentes**

| Archivo | Qué hace |
|---|---|
| `actions/ventas.ts` | Crear, editar y duplicar presupuestos; líneas; enviar, volver a borrador, cancelar, rechazar y aceptar; pedidos y productos. Usan la sesión del usuario: las reglas las ponen RLS y los triggers de la 015. |
| `actions/publico.ts` y `lib/supabase/anonimo.ts` | Aceptar y rechazar desde el enlace, con un cliente **anónimo** y sin la clave de servicio. |
| `components/ventas/Buscador.tsx` | Buscador con sugerencias (ficha 11): clientes por nombre o CIF y productos por nombre o código. Se usa con teclado (↑ ↓ Enter Esc). |
| `components/ventas/CamposPresupuesto.tsx`, `CamposLinea.tsx`, `CamposProducto.tsx` | Formularios. La línea calcula el importe mientras se escribe (ficha 12). |
| `components/ventas/documento.tsx` | Barra de estados y tabla de líneas con totales. En la fase 4 se reutilizan para las facturas. |
| `components/ventas/acciones-cliente.tsx` | `BotonAccion` (confirmación en el sitio, ficha 6) y `EnlaceCliente` (copiar el enlace y preparar el correo). |
| `components/ventas/FirmaCliente.tsx` | Firma con ratón o dedo. Para quien no puede dibujar hay una alternativa: firmar con el nombre escrito. |
| `lib/ventas.ts` | Números escritos con coma, redondeo y desglose del IVA. |

**Cambios en archivos que ya existían**

| Archivo | Cambio |
|---|---|
| `components/FormularioModal.tsx` | Usa `onSubmit` en lugar de `<form action>`: antes, si había un error, React vaciaba lo escrito. Afecta a **todos** los modales del CRM, también a los de RRHH. |
| `CamposEmpresa.tsx`, `actions/crm.ts` | Bloque «Datos de facturación» en la empresa (código postal, provincia, correo de facturación, días de pago y forma de pago). Las notas y tareas pueden ir ligadas a un presupuesto. |
| `oportunidades/[id]/page.tsx` | Sección «Presupuestos» con «Crear presupuesto» ya rellenado con el cliente, el contacto y la oportunidad. |
| `Sidebar.tsx`, `SelectorModulo.tsx`, `iconos.tsx` | Módulo Ventas (Presupuestos, Pedidos y Productos) con icono nuevo. Catálogo sale de Oportunidades. |
| `ui.tsx` | `MigasPan` (ficha 14), `ChipEstado` con símbolo y texto (ficha 10) y `claseTh`. |
| `formato.ts` | `fechaYHora()` → «28/10/2026, 11:46». |
| `CredencialesAcceso.tsx`, `sesion.ts` | El botón del resultado puede decir «Ver pedido» en lugar de «Ir a la ficha». |

## Cómo aplicarlo

1. En el SQL Editor, ejecuta la migración **018** (`20261028140000_presupuesto_publico_emisor.sql`).
2. En `crm/`: `npm run lint` y `npm run build`. Después, `git add`, `commit` y `push` para que Vercel lo despliegue.

## Pruebas (en la app)

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Ventas → «Nuevo presupuesto». Escribe unas condiciones y pulsa «Crear» sin elegir cliente. | El navegador pide el cliente y las condiciones siguen escritas. |
| 2 | Escribe «pil» en Cliente, pulsa ↓ y Enter, y crea el presupuesto. | Se abre la ficha del P2026-000xx nuevo, en borrador y con los días de pago del cliente. |
| 3 | «Añadir línea» → busca «audit», cantidad 2 y descuento 10. | El importe se calcula mientras escribes (10.800,00 € + IVA). Al guardar, la línea sale en la tabla con el IVA desglosado. |
| 4 | Añade una línea de tipo **Sección** y otra de tipo **Nota**. | Salen como título y como texto en cursiva, sin precio. |
| 5 | «Enviar al cliente» → «Enviar presupuesto». | Pasa a *Enviado*, las líneas quedan bloqueadas y aparece el enlace con «Copiar enlace», «Preparar correo» y «Vista previa». |
| 6 | Abre el enlace en una ventana privada (sin sesión), escribe el nombre, firma, marca la casilla y pulsa «Aceptar presupuesto». | «✓ Presupuesto aceptado. Referencia de tu pedido: PV2026-000xx». |
| 7 | Vuelve a la ficha en el CRM. | Estado *Aceptado*, la firma y la huella del documento, y el botón «Ver pedido». En Pedidos aparece *A facturar*. |
| 8 | Abre P2026-00004 (caducado). | Chip «! Caducado» y botón «Hacer uno nuevo», que crea una copia en borrador. |
| 9 | Un presupuesto enviado → «Más acciones → Marcar como rechazado» con un motivo. | *Rechazado*, con el motivo en la ficha. |
| 10 | Entra con una cuenta de **Administración**. | Ve los presupuestos y los pedidos, pero sin botones para cambiarlos, y puede editar Productos. |
| 11 | Entra con una cuenta **Comercial** → Productos. | Ve el catálogo, pero no puede cambiarlo (aviso arriba). |
| 12 | Abre `/catalogo`. | Te lleva a Ventas → Productos. |
| 13 | Abre una oportunidad → «Crear presupuesto». | Cliente, contacto y oportunidad ya vienen elegidos. |

Todo esto se probó en local con Postgres, PostgREST y un navegador automático, con cuentas de admin, comercial y administración.

## Checklist de UX

**Formularios**
- Etiquetas encima de cada campo y obligatorios con «*».
- Campos agrupados en «Para quién» y «Condiciones».
- Valores por defecto: validez de 30 días, días de pago del cliente, cantidad 1 e IVA 21 %. El importe se calcula solo.

**Botones y acciones**
- Un botón principal por estado del presupuesto y del pedido; el resto, en «Más acciones».
- Verbos claros: «Enviar presupuesto», «Aceptar y crear pedido», «Cancelar presupuesto».
- Lo que no se puede deshacer pide confirmación, nombra el presupuesto y usa el rojo de error.
- Respuesta visible: «Guardando…», «Enviando…» y el mensaje de resultado.

**Mensajes**
- Los errores de la base de datos salen en palabras del usuario («Un presupuesto enviado no se edita. Vuelve a ponerlo en borrador.»).
- Las pantallas vacías explican qué aparecerá y ofrecen la acción.

**Datos**
- Fechas como 28/10/2026 e importes como 1.850,00 €, alineados a la derecha.
- Estados con símbolo y texto: «✓ Aceptado», «! Caducado», «✕ Rechazado».
- Buscador en listas y en clientes y productos.

**Navegación**
- Migas de pan y número del documento como título.
- Sección activa resaltada.

**Diseño y accesibilidad**
- Botones de al menos 44 px.
- Combobox y firma escrita para usarlo todo con teclado.
- Solo tokens de color: ningún hex nuevo (la firma usa `currentColor`).

## Defensa (una frase por decisión)

- **Presupuesto y pedido separados:** el presupuesto es la oferta y el pedido el compromiso. Así se ve qué se ofreció y qué se aceptó, y el pedido no se puede «retocar».
- **Un botón principal por estado:** el usuario siempre sabe cuál es el siguiente paso del proceso (borrador → enviar → aceptar).
- **El enlace público usa el rol anónimo y funciones de la base de datos:** el cliente solo puede ver y aceptar su presupuesto, y el CRM no necesita la clave de servicio.
- **Firma en SVG con alternativa escrita:** pesa poco, se guarda en la propia tabla y quien no puede dibujar también puede aceptar.
- **El CRM no envía correos:** el correo de terceros está fuera de alcance. Se copia el enlace o se abre el programa de correo del comercial con el texto preparado.
- **El formulario no se borra si hay un error:** corregir es más rápido que volver a escribir (ficha 4).

## Diario de decisiones

- 28/10/2026 · Fase 3 (Ventas) con la estructura de las capturas de Odoo: lista con avisos, ficha con barra de estados, líneas con secciones y notas, y actividad al lado.
- 28/10/2026 · El catálogo pasa a Ventas → Productos; `/catalogo` redirige.
- 28/10/2026 · «Enviar» activa el enlace del cliente; el envío por correo lo hace el comercial desde su programa (sin SMTP).
- 28/10/2026 · `FormularioModal` usa `onSubmit` para no perder lo escrito cuando hay un error.
- 28/10/2026 · Migración 018: el enlace público enseña los datos del emisor.
