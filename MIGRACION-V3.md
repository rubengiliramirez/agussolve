# AgusSolve v3 — Arreglos de la auditoría

Esta versión aplica todo lo que salió en la auditoría de las dos webs. Sigue los pasos **en este orden**: cada uno funciona aunque el siguiente todavía no esté hecho, así que nunca dejas nada roto a medias.

---

## Paso 0 — Lo más urgente (2 minutos, en Supabase)

**Authentication → Sign In / Providers → Email** → desactiva **"Allow new users to sign up"** → Save.

Hasta ahora cualquiera podía crearse una cuenta con la clave pública y leer todo el CRM. Esto lo cierra en el origen. La migración del paso 1 lo cierra además en la base de datos, por si algún día se vuelve a activar sin querer.

---

## Paso 1 — Base de datos

**1.1** SQL Editor → New query → pega `supabase/migrations/20260930100000_seguridad_y_antispam.sql` → **Run**.

Es idempotente: si la lanzas dos veces no pasa nada. Al final devuelve una fila así:

| perfiles_activos | admins | webhook_secret |
|---|---|---|
| 2 | 0 | 8d80…7503 |

**Copia el valor de `webhook_secret`**: lo necesitas en el paso 3.

**1.2** Hazte administrador (cambia el email por el tuyo), en una consulta nueva:

```sql
update public.perfiles set rol = 'admin', activo = true
where email = 'tu-email@ejemplo.com';
```

Si tu compañero también debe ser admin, repite con su email. A partir de ahora, eso se hace desde el CRM, en **Mi perfil → Equipo**.

**Qué ha cambiado en la base de datos:**

- Las cuentas nuevas nacen **desactivadas**. No ven ni un dato hasta que un admin las activa. Las que ya existían siguen activas.
- Nadie puede cambiarse su propio rol ni activarse a sí mismo.
- Catálogo, plantillas y reglas de automatización solo los cambia un admin.
- Las vistas de Informes ya respetan los permisos de quien consulta.
- La landing ya no puede rellenar columnas internas (valor, responsable, probabilidad…) aunque alguien mande el JSON a mano.
- Máximo 2 solicitudes por email cada 10 minutos y 10 por minuto en total.
- Cuando entra un lead por la web, la base de datos avisa al CRM para mandar el **email de bienvenida** (antes solo salía con los leads creados desde el CRM).

---

## Paso 2 — Supabase Auth (para "¿Has olvidado tu contraseña?")

**Authentication → URL Configuration:**

- **Site URL:** `https://agussolve-crm.vercel.app`
- **Redirect URLs:** añade `https://agussolve-crm.vercel.app/**` (con los dos asteriscos) y, si pruebas en local, `http://localhost:3000/**`.

**Recomendado — Authentication → Emails → Reset Password.** Cambia el enlace de la plantilla por este, para que funcione aunque se abra el correo en otro dispositivo:

```html
<a href="{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=recovery&next=/nueva-contrasena">Crear una contraseña nueva</a>
```

Sin este cambio también funciona, pero solo si el correo se abre en el mismo navegador desde el que se pidió.

---

## Paso 3 — Variables de entorno en Vercel

**Proyecto CRM → Settings → Environment Variables:**

| Variable | Valor | |
|---|---|---|
| `WEBHOOK_SECRET` | el `webhook_secret` del paso 1.1 | nueva |
| `NEXT_PUBLIC_SITE_URL` | `https://agussolve-crm.vercel.app` | nueva, recomendada |
| `RESEND_API_KEY` / `RESEND_FROM` | las de resend.com | ya existían (opcionales) |

> Con el remitente de pruebas `onboarding@resend.dev`, Resend solo entrega correos **a tu propio email**. Para que el de bienvenida llegue a los leads reales hay que verificar un dominio en Resend.

**Proyecto landing:** no cambian las variables (`SUPABASE_URL` y `SUPABASE_ANON_KEY`). Comprueba solo que en **Settings → Build and Deployment** no haya nada sobrescrito a mano (Build Command, Output Directory e Install Command sin el interruptor "Override"). Ahora los lee de `vercel.json`, y el Output Directory pasa de `.` a `dist`.

---

## Paso 4 — Código

En tu Mac, dentro de la carpeta del repo:

1. **Sustituye** las carpetas `crm/`, `landing/` y `supabase/` y los archivos `README.md` y `MIGRACION-V3.md` por los del zip. Sustituir, no fusionar: así no quedan archivos viejos.
2. Si aún existen, **borra** `landing/generate-config.js`, `landing/config.js` y `landing/app.js`.
3. Regenera los `package-lock.json` (el CRM pasa a Next 15 y React 19; la landing ahora tiene dependencias):

```bash
cd crm
rm -rf node_modules package-lock.json .next
npm install
npm run build        # debe terminar sin errores
cd ../landing
rm -rf node_modules package-lock.json
npm install
npm run build        # avisará de que faltan datos de empresa: es normal
cd ..
```

4. Sube todo:

```bash
git add -A
git commit -m "v3: seguridad, Next 15, recuperar contraseña, catálogo, landing compilada y legal"
git pull --rebase
git push
```

Vercel desplegará los dos proyectos solo.

---

## Paso 5 — Datos legales de la landing

Abre `landing/datos-empresa.json` y rellena razón social, NIF, domicilio, ciudad, email y teléfono. Vuelve a hacer push. Mientras falten, el aviso legal y la política de privacidad los muestran en rojo como **[pendiente]**, y en el pie de la landing no aparece el email.

> Los textos legales son un punto de partida redactado para el proyecto, **no asesoramiento jurídico**. Si AgusSolve fuese a operar de verdad, conviene que los revise un profesional.

---

## Paso 6 — Comprobación

**CRM**

- [ ] El login ya no muestra el texto "Los usuarios se crean desde Supabase…" y tiene "¿Has olvidado tu contraseña?".
- [ ] En la barra lateral aparecen **Catálogo** y, abajo, tu avatar enlaza a **Mi perfil**, donde ves la sección **Equipo**.
- [ ] Crea una tarea para mañana a las 9:00 y comprueba que se muestra a las 9:00 (antes salía a las 7:00 u 8:00).
- [ ] En el pipeline, cambia a mano la probabilidad de una oportunidad a 40 %, muévela de fase y comprueba que conserva el 40 %.
- [ ] Los importes de 4 cifras salen con punto: `9.500 €`.

**Landing**

- [ ] Envía el formulario con tu email: aparece el mensaje verde y el lead entra en el pipeline.
- [ ] Envíalo dos veces más seguidas con el mismo email: la tercera vez sale "Ya hemos recibido tu solicitud…".
- [ ] En **Automatizaciones → Últimas ejecuciones** aparece el email de bienvenida de ese lead (real o "Simulado" si no hay Resend).
- [ ] En el inspector (pestaña Red) no hay peticiones a `cdn.tailwindcss.com`, `jsdelivr` ni `fonts.googleapis.com`.
- [ ] El pie enlaza a **Aviso legal** y **Privacidad y cookies**.

**Opcional:** Vercel → proyecto landing → **Analytics → Enable** para ver visitas. No usa cookies. Si no lo activas, la petición a `/_vercel/insights/script.js` da 404 y no afecta a nada.

---

## Si algo falla

| Síntoma | Causa y solución |
|---|---|
| Entro al CRM y pone "Aún no tienes acceso" | Tu perfil está desactivado. Ejecuta el `update` del paso 1.2 con tu email. |
| El build del CRM falla en Vercel con un error de `package-lock` | No se subió el lockfile nuevo. Repite el paso 4.3 y haz push. |
| La landing sale sin estilos | Vercel sigue publicando `.` en vez de `dist`: quita el "Override" del Output Directory (paso 3). |
| No llega el email de bienvenida | Mira Automatizaciones → Últimas ejecuciones. Si no hay nada: revisa `WEBHOOK_SECRET` en Vercel (debe ser idéntico al de la base de datos) y redespliega. Si pone error de Resend: remitente o dominio sin verificar. |
| El enlace de recuperar contraseña da "enlace no válido" | Falta `https://agussolve-crm.vercel.app/**` en Redirect URLs, o se abrió en otro navegador sin el cambio de plantilla del paso 2. |

Para consultar el secreto más adelante:

```sql
select valor from privado.ajustes where clave = 'webhook_secreto';
```
