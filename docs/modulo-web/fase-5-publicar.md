# Fase 5 · Publicar
**Módulo Web para AgusSolve CRM**
26/11/2026 · Hecha y desplegada. La migración 024 ya está ejecutada en Supabase.

## 1. Qué se puede hacer ya

- **Publicar** (solo administrador, DW8). En la ficha, el botón principal es «Publicar web» o «Publicar cambios». Abre una ventana con lo que se ha comprobado:
  - **Bloqueos** (no deja publicar), cada uno con «Arreglar»:
    - sin página de inicio;
    - una sección con campos por revisar;
    - una imagen que se ve en la web sin texto alternativo;
    - una imagen que se borró de la biblioteca.
  - **Avisos** (se puede publicar igualmente):
    - textos de ejemplo entre corchetes sin cambiar;
    - datos legales que faltan, que saldrán como «[pendiente]» (DW14);
    - sin suscripción de mantenimiento (DW9).
  - Una nota opcional para la versión.
  - Al publicar, «✓ Versión N publicada» con enlace a la web.
- **Solicitar publicación** (comercial). La misma ventana, pero crea una tarea para el administrador en la Agenda, con la nota y el enlace a la web. Si ya hay una pendiente no la repite. Al publicar, esas tareas se marcan como completadas.
- **La web pública** en `/w/<dirección>/<página>` (pantalla 7):
  - Sin sesión.
  - Enseña solo la última versión publicada (DW6). Editar el borrador no la cambia.
  - Una dirección o página que no existe da un 404 sencillo, sin nada del CRM.
- **Pestaña Versiones:**
  - todas las versiones con fecha, quién la publicó y la nota;
  - «● En la web» en la que se ve;
  - vista previa de cualquier versión, página a página;
  - «Restaurar al borrador» con confirmación. Copia la versión al borrador y **no publica** (DW13).
- **Archivar** (admin, «Más acciones»): la web deja de verse al momento. Mientras está archivada no se edita. «Recuperar como borrador» la devuelve para editarla y volver a publicarla.
- **Avisos nuevos en la ficha:**
  - «Archivada»;
  - «Los datos legales han cambiado desde que se publicó». Se compara la empresa guardada en la versión publicada con la ficha actual de la empresa.
  - Si no hay nada que publicar, la cabecera dice «✓ Publicada y al día» y tiene el enlace «Ver web publicada ↗».

## 2. Cómo está hecho

| Pieza | Archivo | Para la defensa |
|---|---|---|
| Migración 024 | `20261126100000_web_publicar.sql` | «La instantánea guarda también las imágenes de la web (ruta y texto alternativo): el visitante no puede leer la tabla de imágenes. `restaurar_version()` copia una versión al borrador en una sola transacción y con los permisos de quien la llama (RLS decide).» |
| Comprobaciones | `lib/web/publicacion.ts` | «Una función pura decide bloqueos y avisos. La usa la ficha para enseñarlos y la Server Action para volver a comprobarlos (regla 5).» |
| Web pública | `app/w/[direccion]/[[...ruta]]/route.ts` | «Lee `version_publicada()` con la clave anónima y pinta la página con el mismo `generarPagina()` que la vista previa. La versión se guarda en la caché de Next con la etiqueta `web:<dirección>`; publicar, archivar, borrar o cambiar la dirección la invalidan con `revalidateTag`.» |
| Seguridad | `next.config.mjs`, `middleware.ts` | «Las webs públicas llevan su propia CSP: ningún script, imágenes solo del CRM y de Supabase, y el formulario solo puede enviar al CRM. El middleware de sesión no pasa por `/w/`: un visitante no necesita cuenta y no se consulta Supabase Auth en cada visita.» |
| Acciones | `app/actions/web.ts` | `publicarSitio`, `solicitarPublicacion`, `archivarSitio`, `recuperarSitio`, `restaurarVersion`. |
| Botón y ventana | `components/web/PublicarWeb.tsx` | «Un `<dialog>` nativo con los bloqueos y avisos enlazados a donde se arreglan (ficha 4).» |

**Decisiones de esta fase:**
- Una imagen que se ve en la versión publicada no se puede borrar de la biblioteca hasta volver a publicar sin ella. Si no, la web publicada se quedaría sin imagen.
- La web pública manda `Cache-Control: no-cache`. Lo que se guarda en caché es el dato, no la página. Así el navegador y la CDN no enseñan una versión vieja después de publicar.
- Los enlaces de la web usan la dirección actual, no la guardada en la versión. Si se cambia la dirección, la web sigue funcionando en la nueva.
- Restaurar devuelve también el diseño, el SEO y la plantilla de esa versión. No devuelve el nombre ni la dirección.

## 3. Cómo lo he comprobado

- **Migración 024 en un Postgres local**, con todas las migraciones:
  - publicar guarda las imágenes en la versión;
  - con el borrador cambiado (texto, sección oculta, página borrada y otra nueva), el visitante sigue viendo la versión 1;
  - el anónimo y administración no pueden restaurar;
  - el comercial restaura: vuelven las páginas, las secciones y el diseño de la versión, la web sigue publicada en la versión 1 y aparece «cambios sin publicar»;
  - una versión estropeada falla sin tocar el borrador;
  - el comercial no puede publicar.
  - Después la ejecuté en Supabase.
- **Pruebas de código** (`tsx`):
  - cada bloqueo y cada aviso;
  - el enlace a la ficha de la empresa;
  - qué cuenta como cambio legal;
  - la URL pública de las imágenes;
  - que la web pública enlaza con la dirección actual y se puede indexar.
- **Prueba local de la ruta pública:**
  - no pide sesión;
  - lleva su propia CSP;
  - sin conexión a Supabase da la página «no disponible» (503).
- **En el CRM desplegado**, con un administrador y una web QA nueva (`/w/qa-fase-5`):

  | Prueba | Resultado |
  |---|---|
  | `/w/qa-fase-5` antes de publicar | 404 «Web no encontrada» con su CSP |
  | Ventana de publicar | Avisos de corchetes, datos legales y suscripción, cada uno con enlace |
  | Publicar la versión 1 | Se ve en `/w/qa-fase-5`; texto y CSS iguales a la vista previa; 0 scripts; aviso legal con «[pendiente]»; página inexistente → 404 |
  | Editar el borrador | La web pública no cambia |
  | Publicar la versión 2 | El cambio se ve al momento (la caché se invalida) |
  | Restaurar la versión 1 | El borrador vuelve a la 1, la web sigue en la 2 y sale «Hay cambios sin publicar» |
  | Archivar | 404 al momento; ficha con aviso y sin botón de publicar |
  | Recuperar como borrador | Sigue sin verse; publicar la versión 3 la vuelve a mostrar |
  | Imagen sin texto alternativo en la portada | Publicar bloqueado, con «Arreglar» que lleva a Imágenes |
  | Con el texto puesto, versión 4 | La imagen carga en la web pública (la CSP la deja pasar) |
  | Borrar esa imagen tras quitarla del borrador | Rechazado: «la web publicada todavía la enseña. Vuelve a publicar sin ella y podrás borrarla» |
  | Borrar la web publicada | La confirmación cuenta 5 páginas y 4 versiones; `/w/qa-fase-5` da 404 al momento |

- **Fallos encontrados y corregidos:**
  - En el asistente, cambiar la dirección después de escribir el nombre devolvía el nombre al de por defecto. El efecto que calcula los valores por defecto dependía también de «dirección tocada»; ahora el nombre solo se recalcula al cambiar de empresa.
  - El mensaje al borrar una imagen usada en la versión publicada era confuso. Ahora dice qué hacer.
  - Las dos correcciones se comprobaron otra vez en el CRM desplegado. En el asistente, el nombre se mantiene tras cambiar la dirección (sin llegar a crear la web).
- **Limpieza:** la web QA de la prueba se borró al terminar, con sus versiones e imágenes. Siguen las dos webs del script de la fase 2.

**No probado:**
- El rol comercial en el navegador, es decir, «Solicitar publicación» (solo tengo la sesión de administrador). Sí está probado contra la base de datos que el comercial no puede publicar y sí puede restaurar.
- El formulario de contacto de la web publicada todavía no envía: `/api/web/contacto` es la fase 6.

## 4. Lo siguiente: fase 6

- El formulario de contacto (`/api/web/contacto` con campo trampa y límite por IP) y la bandeja `/web/mensajes`.
- Los indicadores de la lista de webs y la pantalla de plantillas (activar o desactivar).

## 5. Diario de decisiones

> 26/11/2026 · Fase 5 del módulo Web.
>
> **Aceptado:**
> - La versión publicada lleva sus imágenes dentro.
> - Restaurar copia al borrador y no publica.
> - Caché de datos con etiqueta por web más 5 minutos de caducidad; la página no se guarda en el navegador ni en la CDN.
>
> **Cambiado por la IA, para revisar:**
> - «Recuperar como borrador» para sacar una web archivada. No estaba en el plan.
> - No se puede borrar una imagen que enseña la versión publicada.
> - Las secciones con textos entre corchetes avisan antes de publicar, pero no bloquean.
