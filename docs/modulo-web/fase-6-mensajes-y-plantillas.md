# Fase 6 · Mensajes y plantillas
**Módulo Web para AgusSolve CRM**
26/11/2026 · Hecha y desplegada. No tiene migración: usa la tabla `mensajes_web` y la función `recibir_mensaje_web()` de la 022.

## 1. Qué se puede hacer ya

- **El formulario de contacto de las webs publicadas envía de verdad.**
  - Es un formulario HTML normal, sin JavaScript: la web pública no lleva scripts.
  - Envía a `POST /api/web/contacto`, que vuelve a la misma página con un aviso encima del formulario: «✓ Mensaje enviado…» o qué hay que arreglar.
  - Protecciones:
    - campo trampa: si un robot lo rellena, se le responde «enviado» y no se guarda nada;
    - validación con zod, que la base de datos vuelve a comprobar;
    - solo se acepta desde el propio CRM (cabecera `Origin`);
    - máximo 5 envíos por hora desde la misma IP y 50 al día por web.
  - La IP nunca se guarda: solo un hash con sal que cambia cada día.
- **Bandeja de mensajes** (`/web/mensajes`, pantalla 5):
  - mensajes de todas las webs, con filtro por web y por «Sin leer / Leídos», y paginación;
  - el número de mensajes sin leer arriba;
  - abrir un mensaje lo marca como leído;
  - «Responder por correo» abre el correo con el asunto ya puesto;
  - «Marcar como no leído» cierra el mensaje para que no se vuelva a marcar solo;
  - «Borrar mensaje» solo para el administrador, con confirmación.
  - Recuerda que es un cliente de la empresa dueña de la web, no de AgusSolve (DW7).
- **Pestaña Mensajes** en la ficha de cada web: la misma bandeja, solo con los mensajes de esa web.
- **Plantillas** (`/web/plantillas`, pantalla 6):
  - el catálogo con una miniatura real de cada plantilla, el sector, cuántas webs la usan y su versión;
  - el administrador las activa o desactiva;
  - si la plantilla está en uso, la confirmación avisa de que esas webs siguen funcionando;
  - no deja desactivar la última plantilla activa.
- **Menú del módulo:** Webs · Mensajes · Plantillas. El indicador «Mensajes sin leer» de la lista de webs lleva a la bandeja.
- Administración ve un aviso en lugar de los mensajes: solo los gestionan comercial y administrador (DW8, RLS).

## 2. Cómo está hecho

| Pieza | Archivo | Para la defensa |
|---|---|---|
| Envío del formulario | `app/api/web/contacto/route.ts` | «Sin sesión y con la clave anónima: solo puede llamar a `recibir_mensaje_web()`, que comprueba que la web esté publicada y tenga formulario, y aplica los límites. Responde con una redirección 303, así funciona sin JavaScript.» |
| Aviso tras enviar | `lib/web/contacto.ts`, `plantillas/base.ts` | «La ruta pública lee `?contacto=` y el generador pinta el aviso con `role="status"` o `role="alert"`. Un código desconocido no pinta nada.» |
| Bandeja | `components/web/ListaMensajes.tsx` | «Un solo componente para la bandeja general y para la pestaña de la ficha.» |
| Plantillas | `app/(panel)/web/plantillas/page.tsx` | «La miniatura sale del mismo código que crea la web (`lib/web/ejemplo.ts`), igual que en el asistente.» |
| Middleware | `middleware.ts` | «`/api/web/contacto` no pasa por el control de sesión: lo usan visitantes sin cuenta.» |

## 3. Cómo lo he comprobado

- **Pruebas de código** (`tsx`):
  - el formulario lleva la página de vuelta;
  - sin envío no hay aviso;
  - el aviso de éxito y el de límite salen con su rol;
  - un código inventado no enseña nada.
- **Prueba local de la ruta de envío:**
  - campo trampa → «enviado» sin llamar a la base de datos;
  - sin aceptar la privacidad → aviso;
  - correo no válido → aviso;
  - otro `Origin` → 403;
  - una dirección o página rara → 400. No se puede usar para redirigir a otra web.
- **En el CRM desplegado**, con una web QA publicada (`/w/qa-fase-6`):

  | Prueba | Resultado |
  |---|---|
  | Enviar el formulario de verdad desde la página de contacto | Vuelve a `/contacto?contacto=ok#formulario` con «✓ Mensaje enviado» |
  | Campo trampa relleno | Responde «ok» y no se guarda (la bandeja solo tiene los mensajes legítimos) |
  | Sin aceptar privacidad / correo mal escrito | Avisos «privacidad» y «datos» |
  | Más envíos desde la misma IP en la misma hora | Tras el envío real, entran 4 más (5 en total) y el siguiente da «límite» |
  | Web que no existe | 404 |
  | Bandeja | 7 sin leer (5 nuevos y 2 del script QA de la fase 2) |
  | Abrir un mensaje con `<script>` en el texto | Se lee como texto (0 scripts); pasa a leído (7 → 6) |
  | «Marcar como no leído» | Se cierra y vuelve a 7 |
  | Pestaña Mensajes de la ficha → borrar uno | Confirmación con el nombre; desaparece de la lista |
  | Desactivar Portfolio | Deja de salir en el asistente; al activarla vuelve a salir. La dejé activa |
  | La web pública intenta hacer `fetch` | Bloqueado por su CSP, como debe: las webs no ejecutan nada |

- **Fallos encontrados y corregidos:**
  - Las miniaturas de las plantillas no llenaban la tarjeta, porque tenían la escala fija. Ahora se ajustan al ancho de su caja. El asistente usa el mismo componente.
  - Al volver del envío, el aviso quedaba pegado al borde de la pantalla. Se añade margen al ancla `#formulario`.
  - Las miniaturas enseñaban una barra de desplazamiento interior. Ahora no la tienen.
  - La confirmación de borrar una web decía «1 versiones». Ahora usa singular y plural según el número.
- **Limpieza:** la web QA y sus mensajes se borraron al terminar (la confirmación contaba 4 mensajes). Siguen las dos webs del script de la fase 2, con sus 2 mensajes.

**No probado:**
- El rol comercial en el navegador (solo tengo la sesión de administrador).
- El límite de 50 mensajes al día por web: está en la base de datos desde la fase 2, y probarlo en producción habría metido 50 mensajes falsos.

## 4. Qué queda del módulo

- Opcional en el plan: la herramienta del asistente IA y «Redactar con IA».
- Fuera del plan (fase 7): el despliegue automático de cada web con su propio dominio.
- Para ti: el precio del producto «Web: mantenimiento y alojamiento» (SUS-WEB) en el Catálogo.

## 5. Diario de decisiones

> 26/11/2026 · Fase 6 del módulo Web.
>
> **Aceptado:**
> - Formulario sin JavaScript con redirección 303 y aviso en la página.
> - IP guardada solo como hash con sal y fecha.
> - Mensajes en su bandeja, sin pasar a Oportunidades (DW7).
>
> **Cambiado por la IA, para revisar:**
> - El campo trampa responde «enviado» para no dar pistas al robot.
> - «Marcar como no leído» cierra el mensaje.
> - No se puede desactivar la última plantilla activa.
> - La sal del hash es `WEB_IP_SALT` si existe; si no, el `WEBHOOK_SECRET` que ya tenéis. No hace falta configurar nada nuevo en Vercel.
