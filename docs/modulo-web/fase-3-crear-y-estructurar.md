# Fase 3 · Crear y estructurar
**Módulo Web para AgusSolve CRM**
25/11/2026 · Hecha y desplegada. La migración 023 ya está ejecutada en Supabase.

## 1. Qué se puede hacer ya

- **Crear una web** desde Web › «Crear web», con un asistente de 3 pasos (ficha 13):
  1. **Empresa cliente:** buscador por nombre, CIF o ciudad, sin importar las tildes. Si la empresa no existe, «Crear empresa» la da de alta sin salir del asistente y la deja elegida.
  2. **Plantilla:** las 3 del catálogo, cada una con su miniatura real (la portada que tendría esa empresa).
  3. **Datos de la web:**
     - nombre;
     - dirección: se calcula del nombre de la empresa y se comprueba mientras se escribe (formato, palabras reservadas y si ya la usa otra web);
     - los dos colores, con aviso de contraste;
     - vista previa en vivo.
- **Ficha de la web** (`/web/[id]`):
  - migas de pan, estado y avisos que llevan a la acción: cambios sin publicar, datos legales que faltan con enlace a la ficha de la empresa, y publicada sin suscripción;
  - tres pestañas, que se guardan en la URL.

  | Pestaña | Qué hay |
  |---|---|
  | **Páginas** | Lista en el orden del menú con el número de secciones. Añadir, editar (título, dirección, menú y SEO), subir, bajar y borrar con confirmación. La de inicio y las legales no se borran. Vista previa de la página elegida en escritorio y móvil. |
  | **Diseño** | Colores con contraste calculado, logo (se reduce en el navegador a 1920 px y WebP y se sube directo al bucket `web`) y redes sociales (solo `https://`). La vista previa cambia mientras se elige, sin guardar. |
  | **Ajustes** | Nombre, dirección (aviso si la web está publicada), plantilla (cambia el aspecto, no el contenido), suscripción de la misma empresa y SEO. |

- **Borrar una web** (solo administrador), desde «Más acciones». La confirmación nombra la web y cuenta sus páginas, versiones y mensajes. Borra también las imágenes del bucket.
- **Lista de webs:** botón «Crear web», nombres que abren la ficha y búsqueda sin tildes («panaderia» encuentra «Panadería»).

## 2. Cómo está hecho

| Pieza | Archivo | Para la defensa |
|---|---|---|
| Crear la web | `crear_sitio()` (migración 023) | «Web, páginas y secciones se crean en una sola transacción: si algo falla, no queda nada a medias. Es SECURITY INVOKER: RLS decide igual que si se insertara a mano.» |
| Generador | `lib/web/generar.ts` | «Una sola función convierte la instantánea en HTML. La usan el asistente, la ficha y, en la fase 5, la web publicada.» |
| Plantillas | `lib/web/plantillas/*.ts` | «Cada plantilla es CSS más las páginas con las que nace. Las secciones se pintan con la base, y una plantilla puede sobrescribir alguna.» |
| Páginas legales | `lib/web/legal.ts` | «Aviso legal y privacidad salen de la ficha de la empresa. Lo que falta sale como [pendiente] (DW14).» |
| Borrador | `lib/web/borrador.ts` | «La vista previa lee el borrador con la misma forma que la versión publicada.» |
| Acciones | `app/actions/web.ts` | «Cada acción valida y da el mensaje junto al campo. RLS y los triggers deciden de verdad.» |

**Cambio respecto al plan:** el logo no está en el paso 3 del asistente, sino en la pestaña Diseño. El asistente queda en lo mínimo para crear la web y el logo necesita que la web ya exista, porque la imagen se guarda en su carpeta del bucket.

**Adelantado respecto al plan:** el generador, las 3 plantillas y las páginas legales estaban en las fases 4 y 5. Han hecho falta ya para las miniaturas y la vista previa.

## 3. Cómo lo he comprobado

- **Migración 023:** primero en un Postgres local con todas las migraciones.
  - Un comercial crea una web.
  - Una dirección repetida o una sección no válida en la segunda página hacen fallar todo, sin dejar nada a medias.
  - Una web sin páginas se rechaza.
  - Administración no puede crear (RLS) y el visitante no puede llamar a la función.
  - Después la ejecuté en Supabase.
- **Plantillas:**
  - las 3 generan todas sus páginas;
  - todo su contenido inicial pasa la validación;
  - los colores por defecto tienen contraste ≥ 4,5;
  - un nombre de empresa con `<script>` sale escapado;
  - en la vista previa ningún enlace navega.
  - Las revisé en capturas a 1280 px y a 390 px.
- **Vista previa:** el riesgo del apartado 7 del plan está resuelto. El `iframe srcdoc` se ve aunque el CRM envíe `frame-ancestors 'none'` (probado en Chromium). En el CRM desplegado no hay errores de CSP en la consola.
- **En el CRM desplegado, con un administrador y datos «QA-»:**
  - **Asistente:**
    - «Siguiente» sin empresa da aviso;
    - la búsqueda sin tildes funciona;
    - salen las 3 miniaturas;
    - los valores por defecto son correctos;
    - la dirección se comprueba en vivo (ya usada, reservada, formato no válido);
    - el aviso de contraste salta con `#777777`;
    - crear lleva a la ficha con 4 páginas más las 2 legales.
  - **Páginas:**
    - una dirección repetida da error y conserva lo escrito;
    - sin dirección se calcula sola (`/qa-pagina-de-prueba`);
    - subir cambia el orden del menú también en la vista previa;
    - borrar pide confirmación.
  - **Diseño:**
    - el logo se sube al bucket (responde 200 en WebP) y sale en la cabecera;
    - un enlace `http://` se rechaza;
    - colores y redes se guardan y se ven en la vista previa.
  - **Ajustes:**
    - una dirección no válida da error y conserva lo escrito;
    - nombre, dirección y plantilla se guardan.
  - **Borrar:**
    - confirmación con recuento;
    - vuelve a la lista;
    - el logo desaparece de `storage.objects`.
    - La URL pública de la imagen sigue respondiendo un rato por la caché del CDN de Supabase.
  - La web QA de la prueba quedó borrada. Siguen las dos del script de la fase 2.

**No probado:** los roles comercial y administración en el navegador (solo tengo la sesión de administrador). Sus permisos están probados contra la base de datos en local.

## 4. Lo siguiente: fase 4

El editor de secciones (pantalla 4 del plan):
- añadir, ordenar, ocultar y editar las secciones de cada página, con formularios generados a partir de `lib/web/secciones.ts`;
- la biblioteca de imágenes con texto alternativo.

## 5. Diario de decisiones

> 25/11/2026 · Fase 3 del módulo Web.
>
> **Aceptado:**
> - Una función de la BD crea web, páginas y secciones en una transacción.
> - Una sola función de generación para la vista previa y la web publicada.
> - La búsqueda de webs y empresas se hace en el CRM y no en la consulta a la base de datos, para que no importen las tildes.
>
> **Cambiado por la IA, para revisar:**
> - El logo pasa del asistente a la pestaña Diseño.
> - Generador y plantillas se adelantan de las fases 4 y 5 a esta.
