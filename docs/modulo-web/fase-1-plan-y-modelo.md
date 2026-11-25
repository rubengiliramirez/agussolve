# Fase 1 · Plan y modelo de datos
**Módulo Web para AgusSolve CRM: generador de webs con plantillas**
25/11/2026 · **Aprobada** el 25/11/2026 (DW1–DW16, resumen en el apartado 2).

El **despliegue automático en la nube queda fuera** de este plan. El apartado 9 explica cómo encajará después sin rehacer nada.

---

## 0. Antes de empezar

- **Arreglos de la revisión QA.** Siguen sin aplicar.
  - El G4 (oportunidades del CRM tratadas como leads web) roza este módulo, porque el formulario de contacto de las webs genera mensajes nuevos (DW7).
  - Conviene arreglar al menos los graves antes de la fase 6.
- **Migraciones.** Las de este módulo las ejecutas tú en el SQL Editor, como hasta ahora.
- **Datos reales.** No los toco. Las pruebas se hacen con registros «QA-».

---

## 1. Qué es el módulo, en una frase

AgusSolve vende a sus clientes una web hecha con una plantilla y el mantenimiento de esa web. El módulo Web lo gestiona entero:

- crear la web de una empresa eligiendo plantilla;
- rellenar sus páginas por secciones;
- verla en vista previa;
- publicar versiones, que el CRM sirve en internet;
- recibir los mensajes de su formulario de contacto.

> **Para la defensa:** «La plantilla es código: decide *cómo se ve*. La web es datos: decide *qué dice*. Por eso cambiar de plantilla no borra el contenido.»

### Encaje con el resto del ERP

| Módulo existente | Relación con Web |
|---|---|
| Empresas / Contactos | Cada web pertenece a una empresa cliente. Al crearla, nombre, teléfono, correo y dirección se copian de su ficha (ficha 12 de UX: valores por defecto). |
| Ventas | El diseño de la web se presupuesta como cualquier servicio. Se añade el producto «Web: mantenimiento y alojamiento» (suscripción mensual). |
| Facturación | La web puede enlazarse a la suscripción de mantenimiento. Si está publicada sin suscripción activa, el CRM lo avisa. |
| Asistente IA | Más adelante: herramienta para consultar webs y botón «Redactar con IA» en las secciones (fase 6, opcional). |

---

## 2. Decisiones

### Resumen

| # | Decisión | Elegido |
|---|---|---|
| DW1 | Para quién son las webs | Clientes de AgusSolve |
| DW2 | Cómo se editan | Secciones con formulario |
| DW3 | Cómo se genera el HTML | Funciones TypeScript con escape automático |
| DW4 | Dónde se registran las plantillas | Código + tabla de catálogo |
| DW5 | Tipo de web | **Dinámica**: el CRM la sirve leyendo la BD en cada visita |
| DW6 | Qué lee la web pública | **La última versión publicada**, nunca el borrador |
| DW7 | Mensajes del formulario | Bandeja propia (`mensajes_web`), no Oportunidades |
| DW8 | Quién publica | Solo el administrador; el comercial solicita |
| DW9 | Suscripción | No obligatoria, solo aviso |
| DW10 | HTML libre | No: solo los 10 tipos de sección |
| DW11 | Plantillas iniciales | Profesional, Comercio y Portfolio |
| DW12 | Imágenes | Bucket público con nombres aleatorios |
| DW13 | Restaurar versión | Copia al borrador; hay que volver a publicar |
| DW14 | Faltan datos legales | Avisar y publicar con «[pendiente]» |
| DW15 | Borrar | Confirmación simple, también para webs publicadas |
| DW16 | Descarga en ZIP | No |

### DW3 · Cómo se convierte el contenido en HTML

Funciones TypeScript que devuelven HTML con una plantilla etiquetada `html\`…\`` que escapa todo automáticamente.

- Es código puro, sin dependencias.
- La misma función sirve para la vista previa en el navegador (instantánea, sin ir al servidor) y para servir la web pública en el servidor.
- Descartadas:
  - **Componentes React con `renderToStaticMarkup`:** `react-dom/server` tiene restricciones en el App Router.
  - **Plantillas guardadas en la BD:** habría que sanearlas, con riesgo de XSS.

> **Defensa:** «Todo el texto del cliente pasa por una función que escapa `<`, `>`, `&` y comillas, así que nadie puede colar un script en una web.»

### DW4 · Dónde viven las plantillas

- El código de cada plantilla está en `crm/src/lib/web/plantillas/<clave>/`.
- La tabla `plantillas_web` hace de catálogo: nombre, descripción, sector, miniatura y si está activa.
  - Permite la clave foránea desde `sitios_web`.
  - El administrador activa o desactiva plantillas sin tocar código.
- Si una plantilla está en la tabla pero no en el código, aparece como «No disponible».

### DW5 y DW6 · Web dinámica que sirve la versión publicada

- La web pública la sirve el propio CRM en `https://<crm>/w/<direccion>/<pagina>`.
- En cada visita:
  1. Lee de la BD la **última versión publicada**: una instantánea, no el borrador.
  2. La pinta con las funciones de la plantilla.
- Se sigue editando en borrador sin que el visitante vea nada a medias.
- **Publicar** = guardar una nueva instantánea y marcarla como visible.
- **Caché.** Para no consultar Supabase en cada visita, la respuesta se guarda en la caché de Next con la etiqueta `web:<direccion>`. Publicar, archivar o borrar la web invalida esa etiqueta (`revalidateTag`), así que el cambio se ve al momento.

> **Defensa:** «La web lee la base de datos, pero solo la versión publicada. Editar no cambia lo que ve el visitante hasta que el administrador publica.»

### DW7 · Mensajes del formulario de contacto

- Van a una tabla propia, **`mensajes_web`**, y **no** a Oportunidades.
- Quien escribe en la web de la Panadería El Pilar es cliente de la panadería, no de AgusSolve. Si entrara en el pipeline mezclaría ventas ajenas con las propias, que es justo el fallo G4 de la revisión.
- El formulario publica en `POST /api/web/contacto` con la misma protección que la landing:
  - campo trampa (honeypot);
  - límite de envíos por IP;
  - validación con zod.

> **Defensa:** «Cada lead es de quien es dueño de la web.»

### DW8 · Roles

| Rol | Ver webs | Crear y editar | Publicar / archivar | Borrar | Plantillas | Mensajes |
|---|---|---|---|---|---|---|
| Administrador | Sí | Sí | Sí | Sí | Activar / desactivar | Sí |
| Comercial | Sí | Sí | **No** (solicita) | No | Consulta | Sí |
| Administración | Consulta | No | No | No | No | No |
| RRHH / Empleado | No | No | No | No | No | No |

- El comercial ve el botón «Solicitar publicación», que crea una tarea para el administrador. Reutiliza `tareas`.
- Las mismas reglas se aplican en RLS (`tiene_rol('admin','comercial')`, etc.), en `lib/roles.ts` y en las Server Actions.

### DW9 · Ventas y suscripción

- La migración crea el producto «Web: mantenimiento y alojamiento» (código `SUS-WEB`, mensual, sin precio fijado: lo pones tú en Catálogo).
- La web tiene un `suscripcion_id` opcional.
- Publicar **no exige** suscripción. La ficha muestra el aviso «Publicada sin suscripción activa · Crear suscripción» (ficha 17: un aviso que lleva a la acción).

### DW10 · Secciones disponibles

Diez tipos de sección, compartidos por todas las plantillas. Cada plantilla los pinta a su manera. **No hay sección de HTML libre.**

| Tipo | Contenido |
|---|---|
| `portada` | Título, subtítulo, imagen de fondo, botón (texto + enlace) |
| `texto` | Título y párrafos (negrita, cursiva y enlaces; nada más) |
| `servicios` | Lista de 1–12 tarjetas: icono, nombre, descripción, precio opcional |
| `galeria` | 1–24 imágenes con texto alternativo obligatorio |
| `equipo` | Personas: foto, nombre, cargo |
| `opiniones` | Citas con autor. Las escribe el cliente; el formulario recuerda que deben ser reales. |
| `precios` | 1–4 planes con lista de características |
| `preguntas` | Pares pregunta / respuesta (se pintan con `<details>`, sin JavaScript) |
| `contacto` | Datos de contacto, horario y formulario sí/no |
| `mapa` | Dirección y enlace a OpenStreetMap; sin incrustar mapas de terceros, que pondrían cookies |

Cada tipo se define una sola vez, en `lib/web/secciones.ts`:
- el esquema zod que valida el contenido;
- la etiqueta en español;
- los valores por defecto;
- la lista de campos con la que se genera su formulario.

Añadir un tipo nuevo es añadir una entrada ahí y su función de pintado.

### DW11 · Plantillas iniciales

| Clave | Para quién | Páginas que crea |
|---|---|---|
| `profesional` | Consultorías, despachos, clínicas | Inicio, Servicios, Equipo, Contacto |
| `comercio` | Panaderías, tiendas, restaurantes | Inicio (con horario y mapa), Productos, Contacto |
| `portfolio` | Estudios creativos, fotógrafos | Inicio, Trabajos (galería), Sobre mí, Contacto |

La de campaña (una sola página) queda para más adelante. Se añadiría como cuarta carpeta y una fila en el catálogo.

- Cada plantilla define:
  - su hoja de estilos con variables CSS (`--color-principal`, `--color-acento`, `--fuente-titulos`…);
  - la estructura de cabecera y pie;
  - las páginas y secciones iniciales.
- El cliente cambia colores y logo en la pestaña Diseño sin tocar CSS.
- **Fuentes:** pilas de fuentes del sistema. Sin Google Fonts, así no se envían datos de los visitantes a terceros.
- **Accesibilidad:**
  - el selector de colores calcula el contraste y avisa si baja de 4,5:1 (ficha 16);
  - el HTML usa `<header>`, `<nav>`, `<main>` y `<footer>`, y un enlace «Saltar al contenido».

### DW12 · Imágenes

- Bucket nuevo `web`, de **lectura pública**: son imágenes que van a internet.
- Subir y borrar solo lo pueden hacer admin y comercial.
- Los nombres son aleatorios (`<sitio_id>/<uuid>.webp`), así que no se adivinan.
- **Límites:**
  - JPG, PNG o WebP, 2 MB;
  - el navegador las reduce a 1920 px de ancho antes de subirlas.
- El texto alternativo es **obligatorio** para publicar.

### DW13 · Versiones y vuelta atrás

- «Publicar» guarda en `versiones_web` una instantánea JSON con:
  - la web, sus páginas y secciones;
  - los datos legales de la empresa;
  - el número de versión y la versión de la plantilla.
- Una versión no se edita nunca.
- «Restaurar» copia una versión al borrador. **No publica sola**: hay que volver a publicar.
- La ficha avisa «Hay cambios sin publicar» comparando la fecha de la última edición con la de la última publicación.

### DW14 · Datos legales de la web

Una web con formulario recoge datos personales. La LSSI y el RGPD piden identificar al titular y explicar el tratamiento. (No soy abogado: es la referencia general que ya seguís en la landing.)

- Las plantillas generan solas «Aviso legal» y «Privacidad» con los datos de la empresa: razón social, CIF y domicilio.
- Si falta alguno, **se publica igualmente**:
  - antes de publicar, el CRM avisa «Falta el CIF de Panadería El Pilar. El aviso legal mostrará [pendiente]», con enlace a la ficha (ficha 4);
  - el aviso legal publicado lo marca como «[pendiente]», como la landing.
- Como esos datos van en la instantánea, completarlos después no cambia la web publicada. La ficha avisa «Los datos legales han cambiado: vuelve a publicar para actualizar el aviso legal».

### DW15 · Archivar y borrar

- **Archivar** (admin) retira la web de internet sin borrar nada. Se puede volver a publicar.
- **Borrar** (admin) se puede hacer en cualquier estado, con una confirmación que nombra la web y sus consecuencias (ficha 6):
  > «¿Borrar la web Panadería El Pilar? Está publicada en …/w/panaderia-el-pilar y dejará de verse. También se borrarán sus 4 páginas, 3 versiones y 12 mensajes. No se puede deshacer.» · Botones «Cancelar» y «Borrar web».
- Borra en cascada páginas, secciones, versiones y mensajes, y sus imágenes del bucket.

---

## 3. Modelo de datos

```
empresas 1 ── N sitios_web N ── 1 plantillas_web
                  │  └── 0..1 suscripciones
                  ├── 1:N paginas_web 1:N secciones_web
                  ├── 1:N recursos_web        (imágenes)
                  ├── 1:N versiones_web       (instantáneas publicadas)
                  └── 1:N mensajes_web        (formulario de contacto)
```

### Tablas

**`plantillas_web`**: catálogo.

| Campo | Tipo | Notas |
|---|---|---|
| `clave` | text PK | `profesional`, `comercio`, `portfolio`. Coincide con la carpeta del código |
| `nombre`, `descripcion`, `sector` | text | |
| `miniatura` | text | Ruta de la imagen en `/public/plantillas/` |
| `version` | int | Sube cuando cambia el código de la plantilla |
| `activa` | bool | Las inactivas no se ofrecen para webs nuevas |
| `orden` | int | Orden en la galería |

**`sitios_web`**: una web.

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `empresa_id` | uuid FK → empresas, `on delete restrict` | No se puede borrar una empresa que tiene web |
| `plantilla` | text FK → plantillas_web | |
| `suscripcion_id` | uuid FK → suscripciones, `on delete set null` | Opcional (DW9) |
| `nombre` | text, 2–120 | «Web de Panadería El Pilar» |
| `direccion` | text único | Slug: `^[a-z0-9](-?[a-z0-9])*$`, 3–40, sin palabras reservadas (`api`, `admin`, `w`…) |
| `estado` | text | `borrador` / `publicada` / `archivada` |
| `diseno` | jsonb | Colores, logo, favicon, redes sociales. Validado con zod en la API |
| `seo` | jsonb | Título y descripción por defecto, idioma (`es`) |
| `version_publicada` | int null | Número de la versión que ve el visitante |
| `fecha_publicacion`, `fecha_edicion` | timestamptz | `fecha_edicion` la actualiza un trigger al tocar páginas o secciones |
| `creado_por` | uuid FK → perfiles | |
| `fecha_creacion`, `fecha_actualizacion` | timestamptz | |

**`paginas_web`**

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `sitio_id` | uuid FK, `on delete cascade` | |
| `titulo` | text, 1–80 | Sale en el menú |
| `ruta` | text | `''` para la de inicio; si no, slug. Única por web |
| `es_inicio` | bool | Índice único parcial: **una sola página de inicio por web** |
| `en_menu` | bool | |
| `orden` | int | |
| `seo_titulo`, `seo_descripcion` | text null | Si están vacíos, se usan los de la web |
| `tipo` | text | `normal` / `aviso_legal` / `privacidad` (las legales se generan y no se editan) |

**`secciones_web`**

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `pagina_id` | uuid FK, `on delete cascade` | |
| `tipo` | text check | Uno de los 10 de DW10 |
| `orden` | int | |
| `visible` | bool | Ocultar sin borrar |
| `contenido` | jsonb | Lo valida el esquema zod de su tipo; la BD solo comprueba que sea un objeto y que pese menos de 32 KB |

**`recursos_web`**: imágenes subidas. Campos: `id`, `sitio_id`, `ruta` (en el bucket), `nombre_original`, `tipo_mime`, `bytes`, `ancho`, `alto`, `texto_alternativo`, `fecha_creacion`.

**`versiones_web`**: campos `id`, `sitio_id`, `numero` (único por web), `instantanea` (jsonb), `plantilla_version`, `nota`, `publicado_por`, `fecha`. Nadie puede hacer `update` ni `delete`, salvo el borrado en cascada de la web.

**`mensajes_web`**: campos `id`, `sitio_id`, `nombre`, `email`, `telefono`, `mensaje` (≤ 2.000), `acepta_privacidad` (debe ser `true`), `leido`, `ip_hash` (para el límite de envíos, sin guardar la IP en claro), `fecha`.

### Reglas de negocio: dónde se comprueba cada una

| Regla | BD | Server Action |
|---|---|---|
| Dirección con formato válido, única y no reservada | check + unique | Mensaje en español junto al campo |
| Una sola página de inicio y rutas únicas por web | índice único | Sí |
| Contenido de la sección válido para su tipo | tamaño y tipo jsonb | zod (la API decide) |
| Enlaces: solo `https://`, `http://`, `mailto:`, `tel:`, `#ancla` o página interna | | zod |
| Máx. 30 secciones por página y 15 páginas por web | trigger | Sí |
| Publicar: solo admin, con página de inicio visible y todas las imágenes con texto alternativo | RLS + función `publicar_sitio` | Lista de lo que falta, con enlaces |
| Datos legales incompletos | | Aviso, no bloqueo (DW14) |
| Borrar y archivar: solo admin | RLS | Sí |
| No borrar una empresa con web | FK `restrict` | Mensaje en español (evita el fallo M1 de la QA) |

### RLS

- Todas las tablas nuevas con RLS.
- Lectura: `tiene_rol('admin','comercial','administracion')`.
- Escritura: `tiene_rol('admin','comercial')`.
- Borrar `sitios_web`: `es_admin()`.
- Publicar y archivar pasan por las funciones `publicar_sitio(p_sitio)` / `archivar_sitio(p_sitio)`, `security definer`, con `search_path` fijo, que comprueban `es_admin()`.
- La web pública lee con `version_publicada(p_direccion)`, ejecutable por `anon`. Solo devuelve la instantánea de webs con estado `publicada`; nunca borradores ni mensajes.
- `mensajes_web`: `anon` no tiene permisos. El endpoint de contacto inserta con `recibir_mensaje_web(...)`, que valida y limita.
- Las funciones nuevas nacen con `search_path` fijo y `revoke execute … from public`, para no sumar avisos al Security Advisor.

---

## 4. Pantallas

Menú lateral del módulo: **Webs · Mensajes · Plantillas**. Icono del selector: `IconoModuloMarketing`, que ya existe en `iconos.tsx`.

| # | Ruta | Tipo | Qué hay |
|---|---|---|---|
| 1 | `/web` | Lista + indicadores | Tres indicadores arriba: publicadas, borradores, mensajes sin leer (este último enlaza a Mensajes). Buscador y filtro por estado. Columnas: web, empresa, plantilla, estado con texto y símbolo («● Publicada», «○ Borrador», «▪ Archivada», ficha 10), última publicación y mensajes nuevos. Pantalla vacía: «Todavía no hay webs. Crea la primera para una empresa cliente» + «Crear web» (ficha 8). |
| 2 | `/web/nueva` | Formulario por pasos | **Paso 1 de 3:** empresa, con buscador y CIF en cada sugerencia (ficha 11). **Paso 2:** galería de plantillas con miniatura y «Ver ejemplo». **Paso 3:** nombre, dirección (calculada del nombre y editable, con comprobación de disponibilidad mientras se escribe), logo y colores (los de la plantilla por defecto). Botón «Crear web». |
| 3 | `/web/[id]` | Ficha con pestañas | Migas «Web › Webs › Panadería El Pilar» (ficha 14). Cabecera con estado y avisos («Hay cambios sin publicar», «Faltan datos legales», «Sin suscripción»). Botón principal **«Publicar cambios»** (admin) o **«Solicitar publicación»** (comercial). En «Más acciones»: Ver web publicada, Archivar, Borrar (ficha 5). Pestañas: **Páginas** (lista ordenable, añadir y renombrar), **Diseño** (colores con aviso de contraste, logo, favicon, redes), **Imágenes** (biblioteca con texto alternativo), **Mensajes**, **Versiones** (lista con Restaurar) y **Ajustes** (dirección, SEO, suscripción, cambiar plantilla). |
| 4 | `/web/[id]/paginas/[pagina]` | Editor | Tres columnas en escritorio. **1. Secciones:** lista con arrastrar y soltar más botones Subir / Bajar, como la alternativa accesible del Kanban; ojo para ocultar; «+ Añadir sección» abre el catálogo de tipos. **2. Formulario** de la sección elegida, generado a partir de su definición, con etiquetas encima y ayuda debajo (fichas 2 y 3). **3. Vista previa** en un `iframe` con `srcdoc` y `sandbox`, con conmutador Escritorio / Móvil. Se actualiza al escribir, sin guardar. Botón «Guardar sección», con «Guardando…» y aviso «✓ Sección guardada» (ficha 7). Si sales con cambios sin guardar, te avisa. En móvil las columnas pasan a pestañas. |
| 5 | `/web/mensajes` | Lista | Mensajes de todas las webs, filtro por web y leído / no leído. Abrir uno lo marca como leído. |
| 6 | `/web/plantillas` | Lista | Galería del catálogo. El admin activa o desactiva cada plantilla, con confirmación si hay webs que la usan (siguen funcionando). |
| 7 | `/w/[direccion]/[...ruta]` | Pública | La web publicada (DW5–DW6). Sin sesión. |

User flow principal (comercial que crea la web de un cliente):

```
(Inicio) → Webs → «Crear web» → elige empresa ─¿existe?─ no → crearla sin salir
   → elige plantilla → datos básicos → [se crean páginas y secciones con los datos de la empresa]
   → editor: revisa portada, servicios, contacto → «Solicitar publicación»
   → (admin) revisa → «Publicar cambios»
        ─¿falta página de inicio o texto alternativo?─ sí → lista de lo que falta con enlaces
        ─¿faltan datos legales?─ sí → aviso «saldrá [pendiente]» → confirma
   → publicada → «Ver web» → (Fin)
```

---

## 5. Estructura del código

```
crm/src/lib/web/
  html.ts             plantilla etiquetada html`…` con escape + unir()
  secciones.ts        los 10 tipos: esquema zod, etiqueta, valores por defecto, campos del formulario
  plantillas/
    index.ts          registro: clave → { version, estilos, cabecera, pie, pintarSeccion, paginasIniciales }
    base/             cómo pinta cada sección por defecto
    profesional/ comercio/ portfolio/   estilos + lo que cada una sobrescribe
  legal.ts            Aviso legal y Privacidad a partir de los datos de la empresa ([pendiente] si faltan)
  generar.ts          generarPagina(instantanea, ruta) → HTML completo con el CSS de la plantilla incrustado
  publico.ts          leerVersionPublicada(direccion) con caché etiquetada web:<direccion>
  validar.ts          lo que impide publicar y lo que solo avisa, con mensajes en español y enlaces
crm/src/app/actions/web.ts                Server Actions (crear, guardar sección, ordenar, publicar…)
crm/src/app/(panel)/web/…                 pantallas 1–6
crm/src/components/web/                   EditorSecciones, FormularioSeccion, VistaPrevia, GaleriaPlantillas, BibliotecaImagenes
crm/src/app/api/web/contacto/route.ts     formulario de las webs publicadas
crm/src/app/w/[direccion]/[[...ruta]]/route.ts   web pública
supabase/migrations/2026112xxxxxxx_modulo_web.sql
```

Más los toques en lo que ya existe:
- `lib/roles.ts`: módulo `web` y prefijo `/web`.
- `SelectorModulo.tsx` y `Sidebar.tsx`.
- `types/database.ts`.
- `middleware.ts`: `/w/` y `/api/web/contacto` quedan públicas.
- `next.config.mjs`: cabeceras propias para `/w/`.

**Una sola función genera el HTML** para la vista previa y para la web pública. Lo que se ve en el editor es exactamente lo que se publica.

---

## 6. Fases de construcción

Cada fase termina con `npm run build` y `npm run lint` en verde. Las migraciones las ejecutas tú.

| Fase | Entrega | Hecho cuando… |
|---|---|---|
| **2. Base de datos y esqueleto** | Migración completa (tablas, RLS, funciones, triggers, bucket, producto `SUS-WEB`, 3 plantillas en el catálogo). Módulo visible en el selector. Pantalla 1 con su estado vacío. `html.ts` y `secciones.ts`. | Con datos QA- creados por SQL de ejemplo se ven en la lista, y un comercial no puede publicar ni borrar (probado contra RLS). |
| **3. Crear y estructurar** | Asistente de 3 pasos (pantalla 2) y ficha con pestañas Páginas, Diseño y Ajustes (pantalla 3). Plantilla `profesional` completa. | Crear una web genera sus páginas con los datos de la empresa. Las validaciones de dirección, página de inicio y rutas se comprueban con datos QA-. |
| **4. Editor y vista previa** | Pantalla 4, biblioteca de imágenes y los 10 tipos de sección. | Editar cualquier sección se refleja al momento en la vista previa (escritorio y móvil). Un texto con `<script>` sale escapado. Uso completo con teclado. |
| **5. Publicar** | Versiones, restaurar, validación previa, web pública `/w/…` con caché, páginas legales, archivar, borrar y las plantillas `comercio` y `portfolio`. | Lo publicado se ve igual que la vista previa. Editar no cambia la web hasta publicar. Publicar sin CIF avisa y el aviso legal sale con [pendiente]. Archivar y borrar la retiran al momento. |
| **6. Mensajes y extras** | Formulario de contacto, `mensajes_web`, pantalla 5, aviso «sin suscripción» y pantalla 6. Opcional: herramienta del asistente y «Redactar con IA». | Un envío desde la web publicada aparece en Mensajes. El campo trampa y el límite por IP funcionan. |
| *7. Despliegue en la nube* | **Fuera de este plan** (ver apartado 9). | |

Al terminar cada fase dejo un `docs/modulo-web/fase-N-….md` como en Ventas y Facturación, y una pasada del checklist de UX sobre las pantallas nuevas.

---

## 7. Riesgos que compruebo primero

| Riesgo | Cómo lo compruebo | Plan B |
|---|---|---|
| La CSP del CRM (`frame-ancestors 'none'`) podría heredarse en el `iframe srcdoc` de la vista previa y bloquearlo | Prueba mínima al empezar la fase 4 en Chrome, Firefox y Safari | Ruta `/web/vista-previa` con su propia cabecera `frame-ancestors 'self'` |
| Cada visita a una web consulta Supabase | Caché etiquetada por web, que se invalida al publicar, archivar o borrar | — |
| La caché sirve una versión vieja tras publicar | Prueba de la fase 5: publicar y recargar la web pública | Bajar la caché a un tiempo corto (p. ej. 60 s) además de la etiqueta |
| El tamaño de la instantánea con muchas secciones | Límite de 32 KB por sección y 30 secciones por página | — |
| Que la web dentro del dominio del CRM se confunda con el CRM | Cabeceras propias en `/w/` y sin ningún enlace al panel | Se resuelve del todo con el despliegue (apartado 9) |

---

## 8. Qué no entra (por ahora)

- Editor visual de arrastrar sobre la página (descartado en DW2).
- HTML libre (DW10) y descarga en ZIP (DW16).
- Plantilla de campaña (DW11).
- Tienda online, pagos, reservas y blog.
- Varios idiomas por web.
- Dominios propios. Llegarán con el despliegue.
- Estadísticas de visitas. Más adelante, sin cookies.

---

## 9. Cómo encajará el despliegue automático (solo diseño, no se hace ahora)

Con una web dinámica, desplegar no es subir archivos: es **dar a cada web su propia dirección en la nube**. Lo que ya existirá:

- la ruta `/w/[direccion]`;
- `version_publicada()`;
- la caché.

Se amplía así:

1. **Elegir dónde corre la web pública.** Se decide en esa fase:
   - **A.** El mismo proyecto del CRM, que reconoce el dominio en el middleware.
   - **B.** Un proyecto de Vercel aparte, «agussolve-webs», con solo la parte pública. El código de `lib/web/` ya está separado para poder moverlo.
2. **Subdominios.** `<direccion>.<dominio de AgusSolve>` con un dominio comodín. El middleware traduce el dominio a la `direccion` de la web.
3. **Dominios propios.** El admin escribe el dominio del cliente en Ajustes. El CRM lo añade al proyecto por la API de dominios de Vercel y muestra los registros DNS que el cliente debe configurar.
4. **Tabla `dominios_web`:**
   - `sitio_id` y `dominio`;
   - `estado`: pendiente / verificado / error;
   - fechas.
5. **Token de Vercel** en una variable de entorno de servidor. Nunca en la BD ni en el navegador.
6. **Al verificarse el dominio**, se ofrece guardar la URL en `empresas.sitio_web`.
7. **Formulario de contacto.** Con dominios distintos al del CRM, `POST /api/web/contacto` necesitará CORS limitado a los dominios verificados.

Los detalles exactos de la API de Vercel los compruebo en su documentación al llegar a esa fase.

---

## 10. Diario de decisiones

> 25/11/2026 · Se pidió a la IA planificar un módulo Web dentro del CRM que genere webs a partir de plantillas, tipo WordPress, dejando el despliegue en la nube para más adelante. La IA propuso 16 decisiones con opciones y el grupo eligió.
>
> **Aceptado tal como recomendaba la IA:**
> - DW1: webs para clientes.
> - DW2: secciones con formulario.
> - DW3: funciones TypeScript.
> - DW4: código + catálogo.
> - DW6: se sirve la versión publicada.
> - DW7: bandeja propia de mensajes.
> - DW8: solo el admin publica.
> - DW9: suscripción solo con aviso.
> - DW10: sin HTML libre.
> - DW12: bucket público.
> - DW13: restaurar al borrador.
>
> **Cambiado por el grupo respecto a la recomendación:**
> - **DW5:** web dinámica en vez de estática. Así la web la sirve el CRM desde la BD.
> - **DW11:** tres plantillas, sin la de campaña.
> - **DW14:** avisar y publicar con [pendiente] en vez de bloquear.
> - **DW15:** confirmación simple en vez de obligar a archivar antes de borrar.
> - **DW16:** sin descarga en ZIP.
>
> **Descartado:**
> - Webs solo para AgusSolve.
> - Editor visual de arrastrar.
> - Plantillas en la BD.
> - Mensajes en Oportunidades.
