# Fase 2 · Base de datos y esqueleto
**Módulo Web para AgusSolve CRM**
25/11/2026 · Hecha. Falta que ejecutes la migración en Supabase.

## 1. Qué tienes que hacer tú

1. **Ejecutar la migración.** En el SQL Editor de Supabase, pega y ejecuta entera `supabase/migrations/20261125100000_modulo_web.sql`.
   - Va en una transacción: si algo falla, no se queda a medias.
   - Es repetible.
   - Al final enseña cuatro comprobaciones:

     | Comprobación | Resultado esperado |
     |---|---|
     | `plantillas_web` | 3 |
     | `tablas con RLS` | 7 |
     | `producto SUS-WEB` | 1 |
     | `bucket web público` | true |

2. **(Opcional) Datos de prueba.** Ejecuta `docs/modulo-web/datos-prueba-fase-2.sql` para ver la lista con contenido. Crea, todo con el prefijo «QA-»:
   - la empresa «QA- Panadería Web»;
   - una web en borrador;
   - una web publicada con cambios sin publicar;
   - 2 mensajes sin leer.

   El bloque del final del archivo lo borra todo.
3. **Precio del producto.** En Ventas › Productos, pon el precio de «Web: mantenimiento y alojamiento» (`SUS-WEB`). Se crea a 0 € porque el precio lo decidís vosotros (DW9).
4. **Desplegar** (`npx vercel --prod` desde `crm/`) cuando quieras verlo en Vercel. **Ejecuta antes la migración**: si no, la pantalla Web dará error al no encontrar las tablas.

## 2. Qué se ha hecho

### Base de datos (`20261125100000_modulo_web.sql`)

| Pieza | Qué hace |
|---|---|
| 7 tablas | `plantillas_web` (catálogo con las 3 plantillas), `sitios_web`, `paginas_web`, `secciones_web`, `recursos_web`, `versiones_web` y `mensajes_web`, todas con RLS según la matriz DW8 |
| `proteger_estado_sitio` (trigger) | Una web nace siempre en borrador. Solo un administrador cambia su estado o su versión visible, aunque alguien haga un UPDATE directo desde la API |
| Índices únicos | Una sola página de inicio por web, rutas únicas dentro de cada web y direcciones únicas entre webs |
| `limitar_contenido_web` (trigger) | Máximo 15 páginas por web y 30 secciones por página |
| `marcar_edicion_web` (trigger) | Tocar una página o sección actualiza `fecha_edicion`, de ahí sale «Hay cambios sin publicar» |
| `publicar_sitio()` | Solo admin. Exige página de inicio. Guarda la instantánea (web + páginas + secciones visibles + datos legales de la empresa) como versión nueva y la marca visible |
| `archivar_sitio()` | Solo admin. La web deja de verse |
| `version_publicada()` | Lo único que puede leer un visitante (`anon`): la instantánea de una web publicada. Nunca borradores ni mensajes |
| `recibir_mensaje_web()` | La puerta del formulario de contacto. Solo para webs publicadas con formulario. Exige aceptar la privacidad. Límites: 5 por hora desde la misma IP y 50 al día por web |
| Bucket `web` | Lectura pública, 2 MB, JPG/PNG/WebP. Suben y borran admin y comercial |
| Producto `SUS-WEB` | «Web: mantenimiento y alojamiento», suscripción mensual |

Todas las funciones nuevas tienen `search_path` fijo y permisos de ejecución recortados, así que no añaden avisos al Security Advisor.

### Código del CRM

| Archivo | Qué hay |
|---|---|
| `crm/src/lib/web/html.ts` | La plantilla etiquetada `` html`…` `` que escapa todo lo que se mete con `${…}` (DW3). Incluye `enlaceSeguro()`, que solo deja pasar `https://`, `http://`, `mailto:`, `tel:`, `#ancla` o `/pagina`, y `textoConFormato()`, que solo admite **negrita**, *cursiva* y enlaces |
| `crm/src/lib/web/secciones.ts` | Los 10 tipos de sección. Cada uno es una lista de campos de la que salen la validación con zod (con mensajes en español junto a cada campo), el contenido inicial y, en la fase 4, el formulario del editor |
| `crm/src/types/web.ts` | Tipos del módulo y los estados con texto, símbolo y color (● Publicada, ○ Borrador, ▪ Archivada) |
| `crm/src/app/(panel)/web/page.tsx` | Pantalla 1: indicadores (publicadas, borradores, mensajes sin leer), buscador por web, dirección o cliente, filtros por estado y la tabla. Administración solo consulta y no ve los mensajes |
| `lib/roles.ts`, `SelectorModulo.tsx`, `Sidebar.tsx`, `iconos.tsx` | Módulo «Web» en el selector, con icono propio de ventana con globo, y su menú lateral |

## 3. Cómo lo he comprobado

- **Migración.** La he ejecutado sobre un Postgres 16 local con **todas** las migraciones anteriores, dos veces seguidas. Después he pasado 30 pruebas de comportamiento (24 + 6) con usuarios admin, comercial, administración y visitante:
  - un comercial no puede publicar, ni cambiar el estado, ni borrar;
  - administración no puede editar;
  - el visitante no ve las tablas y solo lee la versión publicada, nunca el borrador;
  - el 6.º mensaje en una hora desde la misma IP se rechaza;
  - no se puede borrar una empresa que tiene web;
  - borrar una web se lleva en cascada sus páginas, secciones, versiones y mensajes;
  - los límites de 15 páginas y 30 secciones funcionan.
- **Escape y validación.** 25 pruebas de `html.ts` y `secciones.ts`. Entre ellas:
  - `<script>` y comillas salen escapados;
  - `javascript:` y `data:` no pasan como enlaces;
  - cada error de validación sale en español y en su campo.
- **Datos de prueba.** El script y su limpieza, también probados en local.
- **Compilación.** `npm run lint` y `npm run build` pasan.
  - En mi entorno Google Fonts está bloqueado, así que he compilado con la fuente simulada. En Vercel se descarga la real y no cambia nada.

**No lo he visto en el navegador**: necesita la migración en tu Supabase. Cuando la ejecutes, abre **Web** en el selector de módulos.

## 4. Qué falta y llega en la fase 3

La pantalla 1 todavía **no tiene botón «Crear web»**, y los nombres de la tabla no enlazan a ninguna ficha. Esas pantallas llegan en la fase 3:
- el asistente de 3 pasos;
- la ficha con las pestañas Páginas, Diseño y Ajustes.

Hasta entonces, las webs solo se crean con el script de prueba.

## 5. Diario de decisiones

> 25/11/2026 · Fase 2 del módulo Web. Se pidió a la IA la base de datos y el esqueleto según el plan aprobado.
>
> **Aceptado:**
> - El estado de la web lo protege un trigger, además de RLS. Así un comercial no puede publicar con un UPDATE directo.
> - La validación de cada sección sale de su lista de campos, que es la misma que generará el formulario.
>
> **Añadido por la IA, para revisar:**
> - Límites del formulario: 5 mensajes por hora desde la misma IP y 50 al día por web.
> - Icono propio del módulo (ventana con globo) en vez del megáfono de Marketing.
>
> **Pendiente:** el botón «Crear web» y la ficha (fase 3).
