# Fase 8 · Copiloto en las fichas y lectura de facturas con IA

30/10/2026 · El asistente se abre dentro de las fichas de oportunidad, cliente y factura, y sabe qué estás mirando. En Gastos, la IA lee la foto o el PDF de una factura de proveedor y rellena el formulario.

**Sin migración nueva:** `agente_conversaciones.contexto`, el canal `ocr` y las columnas `facturas_recibidas.origen` y `datos_ocr` ya estaban en la 017 y la 016.

**Sin dependencias nuevas.**

**Sin variables nuevas:** usa las mismas que la fase 7 (`OPENROUTER_API_KEY` y `OPENROUTER_MODEL`). El modelo Nemotron 3.5 Super **VL** es de visión, así que lee imágenes. Los PDF pasan antes por el analizador gratuito de OpenRouter (`file-parser`, motor `cloudflare-ai`).

## Archivos

| Archivo | Qué es |
|---|---|
| `components/asistente/Copiloto.tsx` (nuevo) | Botón flotante **«Preguntar a la IA»** y panel lateral.<br>· Es un diálogo accesible: Escape o un clic en el fondo lo cierran y el foco vuelve al botón.<br>· Ofrece tres sugerencias según la ficha.<br>· Muestra las propuestas con «Confirmar» y «Descartar», y un enlace «Abrir esta conversación en el Asistente».<br>· La conversación se mantiene al cerrar y volver a abrir el panel. |
| `oportunidades/[id]`, `empresas/[id]`, `facturacion/facturas/[id]` | Incluyen el copiloto, solo si la IA está configurada. |
| `app/actions/asistente.ts` | `enviarMensaje` recibe la ficha (`contexto_tipo`, `contexto_id`).<br>· Lee la ficha con RLS: si no puedes verla, el copiloto no sabe nada de ella.<br>· Guarda la ficha en `contexto` y se la pasa al modelo como «Contexto».<br>· Devuelve la respuesta y las propuestas para que el panel no tenga que recargar la página. |
| `lib/agente/bucle.ts` | Las instrucciones añaden el contexto de la pantalla: «La persona está viendo la oportunidad X (id …)». |
| `lib/agente/herramientas.ts` | Dos herramientas de consulta nuevas: `ver_empresa` y `ver_factura` (por id o por número). Las pueden usar los roles del CRM. |
| `lib/agente/ocr.ts` (nuevo) | `leerFactura`:<br>· Envía la imagen como `image_url` y el PDF como `file`, con el plugin `file-parser`.<br>· Usa temperatura 0 y un máximo de 50 segundos.<br>· Valida la respuesta con zod, que acepta «1.234,56», «28/10/2026» y «B-50.123.456».<br>· `revisarLectura` avisa si base + IVA − retención ≠ total, si falta el número o la fecha, o si el NIF no tiene 9 caracteres.<br>· Cada lectura queda en el registro del agente como `leer_factura`. |
| `app/actions/ocr.ts` (nuevo) | `leerFacturaProveedor`:<br>· Solo admin y administración.<br>· Admite JPG, PNG, WebP y PDF de hasta 900 KB.<br>· Busca el proveedor por NIF y, si no lo encuentra, por nombre.<br>· No guarda el gasto.<br><br>`crearProveedorLeido` da de alta el proveedor leído, solo si la persona pulsa el botón. |
| `components/facturacion/LectorFactura.tsx` (nuevo) | Bloque «¿Tienes la factura? Deja que la IA rellene los campos» con el botón **«Leer foto o PDF»**.<br>· Las fotos se reducen en el navegador (1600 px, JPEG al 80 %): una foto de 7 MB se queda en unos 540 KB.<br>· Después guarda el original en el almacenamiento privado (`ocr/…`). |
| `components/facturacion/CamposGasto.tsx` | Rellena los campos con lo leído.<br>· Elige el proveedor o, si no existe, ofrece «Crear proveedor».<br>· Muestra los avisos en rojo.<br>· Desmarca «Ya la he revisado», así que el gasto entra **por revisar**.<br>· Envía `origen=ocr` y `datos_ocr`. |
| `app/actions/finanzas.ts` | `guardarGasto` guarda `origen = 'ocr'` y lo que leyó la IA en `datos_ocr`, para poder comparar con lo que corrigió la persona. |
| `components/asistente/ChatAsistente.tsx` | Las palabras muy largas (correos, ids) se parten y no se salen de la burbuja. |

## Cómo aplicarlo

1. En `crm/`: `npm run lint` y `npm run build`.
2. Desde la raíz: `git add .`, `git commit -m "Fase 8: copiloto y lectura de facturas"` y `git push`.
3. En `crm/`: `npx vercel --prod`.

## Pruebas (las hace Claude en Vercel con Chrome)

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Ficha de una oportunidad → «Preguntar a la IA» → «Resume esta oportunidad y su última actividad». | Resume **esa** oportunidad sin preguntar cuál. El registro muestra `ver_oportunidad` con su id. |
| 2 | En el mismo panel: «Crea una tarea para llamar mañana a las 10». | Sale una propuesta en el panel. Al confirmar, la tarea aparece en la ficha. |
| 3 | Ficha de un cliente → «¿Cuánto nos debe?». | Usa `ver_empresa` y responde con datos de ese cliente. |
| 4 | Ficha de una factura → «¿Está cobrada?». | Usa `ver_factura` y responde con lo pendiente. |
| 5 | Escape, clic en el fondo y móvil. | El panel se cierra. En el móvil ocupa toda la pantalla. |
| 6 | Gastos → Registrar gasto → «Leer foto o PDF» con una foto de una factura real. | Rellena proveedor, número, fechas, concepto e importes, y guarda el original. El gasto entra «Por revisar». |
| 7 | Lo mismo con un PDF. | Igual. Si el proveedor no existe, ofrece crearlo. |
| 8 | Un PDF de más de 900 KB. | Pide una foto, sin llamar al modelo. |

**Probado en local**, con el modelo simulado:
- Copiloto en las tres fichas: usa la herramienta correcta con el id de la ficha y guarda el contexto en la conversación.
- La segunda pregunta va a la misma conversación.
- La propuesta se descarta desde el panel.
- Escape devuelve el foco al botón y un clic en el fondo cierra el panel.
- En el móvil ocupa toda la pantalla.
- Foto de 7 MB:
  - el modelo recibe 543 KB;
  - el proveedor se reconoce por NIF;
  - el gasto queda «Por revisar» con `origen = ocr` y `datos_ocr`.
- PDF:
  - viaja con el plugin `file-parser` (`cloudflare-ai`);
  - el NIF «B-50.123.456» queda como B50123456 y la fecha «28/10/2026» como 2026-10-28;
  - el aviso de importes que no cuadran aparece en rojo;
  - «Crear proveedor» funciona;
  - el total lo calcula el CRM: 242 €, aunque la IA leyó 250.
- Si la respuesta no se puede leer: mensaje claro y fila de error en el registro.
- PDF de 4 MB: se rechaza sin llamar al modelo.
- Administración ve el lector y el comercial ve el copiloto.
- Regresión de la fase 7 sin cambios.
- Sin errores en las páginas.

**Solo en Vercel:** la subida del original al almacenamiento (en local no hay Storage).

## Defensa (una frase por decisión)

- **El copiloto lee la ficha con la sesión de la persona.** Si no tiene permiso para verla, el contexto queda vacío y el modelo no recibe nada.
- **La ficha va como contexto y el modelo usa las herramientas para consultarla.** Los datos se leen en el momento con RLS, en vez de copiarlos enteros en el mensaje.
- **El panel no recarga la ficha al responder.** Es más rápido, y la ficha solo se refresca cuando se confirma un cambio.
- **La IA rellena el formulario, pero no guarda.** El gasto queda «Por revisar» y la persona lo comprueba con el documento, porque un OCR se equivoca con los números.
- **El total lo calcula siempre el CRM y avisa si no cuadra con lo leído.** Si el modelo lee mal un importe, la base de datos no acaba con un total incoherente.
- **Se guarda lo que leyó la IA en `datos_ocr`.** Así se puede ver cuánto acierta y qué se corrigió.
- **Las fotos se reducen en el navegador.** Las acciones del servidor admiten 1 MB y el modelo gratuito tarda menos con imágenes pequeñas.
- **Fetch directo para el OCR, sin LangChain.** El formato de archivos y el plugin de PDF son propios de OpenRouter.
- **El proveedor nuevo solo se crea si la persona pulsa el botón.** Igual que con las propuestas del agente: nada cambia sin que alguien lo decida.

## Diario de decisiones

- 30/10/2026 · Fase 8: copiloto en las fichas de oportunidad, cliente y factura, con el contexto de la ficha y las herramientas `ver_empresa` y `ver_factura`.
- 30/10/2026 · Lectura de facturas de proveedor con IA en Gastos.
  - Imágenes al modelo de visión y PDF con `file-parser`.
  - Validación con zod y avisos de importes.
  - El gasto entra por revisar.
- 30/10/2026 · Se quitan los avisos de «simulación» y «datos de ejemplo» de las pantallas. El pie del PDF y la marca del QR se mantienen.
