# Fase 4 · Editor de secciones e imágenes
**Módulo Web para AgusSolve CRM**
25/11/2026 · Hecha y desplegada. Esta fase no tiene migración: usa las tablas y políticas de la 022.

## 1. Qué se puede hacer ya

- **Editor de cada página** (`/web/[id]/paginas/[pagina]`, pantalla 4 del plan). Se entra con «Editar contenido» desde la pestaña Páginas. Los roles que solo leen ven «Ver contenido», sin poder cambiar nada. Tiene tres columnas:

  | Columna | Qué hay |
  |---|---|
  | **Secciones** | La lista en orden, con un resumen de cada una. Se ordenan **arrastrando** o con ↑ ↓ (para teclado y móvil). Se pueden **ocultar** (no salen ni en la vista previa ni en la web, pero no se borran) y **borrar**, con una confirmación junto a la sección. «+ Añadir sección» abre el catálogo de los 10 tipos y la pone debajo de la elegida. |
  | **Formulario** | Se genera solo a partir de la definición del tipo (`lib/web/secciones.ts`): etiquetas encima, asterisco en lo obligatorio, ayuda debajo y el error junto al campo. Las listas (servicios, fotos, preguntas…) se pueden añadir, quitar y reordenar respetando su mínimo y su máximo. Al guardar con errores sale un resumen arriba con enlaces a cada campo, y recibe el foco. A partir de ahí los errores se recalculan mientras se escribe. |
  | **Vista previa** | Cambia mientras se escribe, 250 ms después de parar y sin guardar. Marca con un borde naranja la sección que se edita. En escritorio y en móvil. |

  - Si se cambia de sección con cambios sin guardar, aparece un aviso en la propia página con «Guardar y seguir», «Descartar cambios» o «Seguir editando». No se usa la ventana nativa del navegador. Al cerrar la pestaña sí avisa el navegador.
  - Una sección nueva sale con marcadores entre corchetes en lo obligatorio («[Nombre]», «[Pregunta]»), para que se vea en la vista previa qué falta escribir.
  - Encima del editor hay pestañas para saltar a otra página de la web sin volver a la ficha.
- **Elegir imágenes:** los campos de imagen abren la biblioteca de la web en un `<dialog>` nativo, que atrapa el foco y se cierra con Esc. Desde ahí se elige una imagen o se sube una nueva con su texto alternativo. Si la imagen elegida no tiene texto alternativo, se avisa debajo y se puede escribir ahí mismo.
- **Pestaña «Imágenes»** de la ficha:
  - la biblioteca completa, con tamaño y dimensiones;
  - subir varias a la vez;
  - aviso de cuántas no tienen texto alternativo, y editarlo en cada tarjeta;
  - borrar. La API no deja borrar una imagen en uso y dice dónde se usa: «se usa en la página «Inicio». Cámbiala allí primero».

## 2. Cómo está hecho

| Pieza | Archivo | Para la defensa |
|---|---|---|
| Formulario generado | `components/web/FormularioSeccion.tsx` | «El formulario no se escribe a mano para cada tipo: se recorre la lista de campos de la sección. Añadir un campo en `secciones.ts` lo añade al formulario, a la validación y al contenido inicial.» |
| Editor | `components/web/EditorPagina.tsx` | «Orden, visibilidad y borrado se guardan al momento. El contenido se guarda con un botón. La vista previa usa el mismo generador que la web publicada.» |
| Validación | `validarContenido()` en `lib/web/secciones.ts` | «El mismo esquema zod valida en el navegador, para avisar antes, y en la Server Action, que es la que decide (regla 5).» |
| Acciones | `app/actions/web.ts` | `guardarSeccion` comprueba además que las imágenes son de la biblioteca de esa misma web. `ordenarSecciones` rechaza el orden si la página ha cambiado mientras tanto. `borrarImagen` busca los usos en el logo y en todas las secciones. |
| Subida | `lib/web/subida.ts` | «La imagen se reduce en el navegador a 1920 px y WebP y va directa al bucket con la sesión del usuario: RLS del bucket decide y no pasa por Vercel. Lo usan el logo, el editor y la biblioteca.» |
| Vista previa | `components/web/VistaPrevia.tsx` | «En el editor el iframe lleva `allow-same-origin` pero **no** `allow-scripts`: dentro no se ejecuta nada, y el CRM puede leer el documento para ir a la sección que se edita.» |

## 3. Cómo lo he comprobado

- **Pruebas de código** (`tsx`):
  - el contenido inicial de los 10 tipos pasa la validación, salvo la galería, que necesita al menos una foto;
  - el resumen de cada sección;
  - una sola `h1` por página en los dos casos (portada al principio y portada más abajo).
- **`tsc`, `eslint` y `next build`** sin errores.
- **En el CRM desplegado**, con un administrador y una web QA creada con el asistente («Web de QA- Panadería Web», plantilla Comercio):

  | Prueba | Resultado |
  |---|---|
  | Título vacío y «Guardar sección» | Resumen arriba con el foco, «! Falta «título».» junto al campo; al escribir, el error se va solo |
  | Título `Pan <script>alert(1)</script> & "cosas"` | En la vista previa sale escapado (`&lt;script&gt;`), 0 `<script>` en el iframe; se guarda |
  | Cambiar de sección con cambios | Aviso con las tres opciones; «Descartar» vuelve a lo guardado |
  | Añadir una Galería | Se coloca debajo de la elegida, con su mensaje |
  | Subir con ↑, arrastrar, ocultar, mostrar, borrar | Todo se guarda y se mantiene al recargar; la sección oculta no sale en la vista previa |
  | Subir una imagen desde el editor | Bucket `web`, WebP, texto alternativo puesto; sale en la vista previa con su `alt` |
  | Borrar una imagen en uso (biblioteca) | Rechazado: «se usa en la página «Inicio»» |
  | Subir otra, ver el aviso de «sin texto alternativo» y borrarla | Aviso correcto; borrada |
  | Cambiar texto alternativo | Guardado |

- **Fallos encontrados y corregidos:**
  - Una imagen opcional que se dejaba vacía (`null`) no pasaba la validación. Ahora `null` cuenta como vacío. Lo detectó la prueba del contenido inicial: afectaba a «Equipo» y «Portada».
  - Si una portada no era la primera sección, la página tenía dos `h1`. Ahora solo la portada que abre la página lleva `h1`; las demás bajan a `h2`.
  - El sobretítulo del editor repetía «web» («Contenido de la web Web de…»).
  - Las dos primeras correcciones se volvieron a comprobar en el CRM desplegado: la portada movida abajo sale como `h2` y la página tiene un solo `h1`.
- **Limpieza:** esa web QA y su imagen se borraron al terminar, desde «Borrar web». Siguen las dos webs del script de la fase 2.

**No probado:** los roles comercial y administración en el navegador (solo tengo la sesión de administrador). Las acciones comprueban el rol igual que en la fase 3 y RLS decide en la base de datos.

## 4. Lo siguiente: fase 5

Publicar: el botón de publicar del administrador y «Pedir publicación» del comercial, la web pública en `/w/<dirección>` leyendo la última versión, el historial de versiones con restaurar al borrador y el formulario de contacto con su bandeja de mensajes.

## 5. Diario de decisiones

> 25/11/2026 · Fase 4 del módulo Web.
>
> **Aceptado:**
> - El orden, la visibilidad y el borrado de secciones se guardan al momento; el contenido, con «Guardar sección».
> - La misma validación zod en el navegador y en el servidor.
> - Confirmaciones dentro de la página, no con la ventana del navegador (DW15: confirmación simple).
>
> **Cambiado por la IA, para revisar:**
> - Las secciones nuevas salen con marcadores «[Etiqueta]» en lo obligatorio, en vez de vacías.
> - Una portada que no abre la página pinta su título como `h2`.
