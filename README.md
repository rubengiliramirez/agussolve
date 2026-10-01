# AgusSolve — Arquitectura funcional

Proyecto final de DAM. Dos aplicaciones desplegadas por separado contra una única base de datos Supabase.

> **¿Vienes de la versión anterior?** Los pasos para aplicar los arreglos de la auditoría (SQL, Vercel, Supabase y git) están en [`MIGRACION-V3.md`](MIGRACION-V3.md).

```
agussolve/
├── supabase/migrations/
│   ├── 20260918120000_create_oportunidades.sql   ← 1º: tabla base
│   ├── 20260923090000_ampliar_enum_estado.sql    ← 2º: SOLO, en su propia consulta
│   ├── 20260923091000_crm_completo.sql           ← 3º: modelo relacional completo
│   └── 20260930100000_seguridad_y_antispam.sql   ← 4º: roles, perfiles activos, antispam, webhook
├── landing/                                      ← Proyecto Vercel #1 (estático)
│   ├── index.html                                ← página + lógica del formulario
│   ├── aviso-legal.html · privacidad.html
│   ├── datos-empresa.json                        ← datos legales (rellenar)
│   ├── src/estilos.css · tailwind.config.js      ← Tailwind, compilado en el build
│   ├── fonts/ · img/                             ← fuentes e imágenes propias
│   ├── build.js                                  ← genera dist/ (config, CSS, CSP…)
│   ├── vercel.json
│   └── package.json
└── crm/                                          ← Proyecto Vercel #2 (Next.js 15)
    ├── tailwind.config.ts                        ← tokens de DESIGN.md
    ├── src/
    │   ├── middleware.ts                         ← protege todas las rutas
    │   ├── types/database.ts
    │   ├── lib/
    │   │   ├── supabase/{server,client,middleware}.ts
    │   │   ├── sesion.ts                         ← sesión cacheada por petición
    │   │   ├── automatizaciones.ts               ← motor de reglas
    │   │   ├── email.ts                          ← envío con Resend
    │   │   └── formato.ts
    │   ├── app/
    │   │   ├── (panel)/                          ← área privada, con barra lateral
    │   │   │   ├── page.tsx                      ← Resumen
    │   │   │   ├── pipeline/  contactos/  empresas/  oportunidades/[id]/
    │   │   │   ├── agenda/  informes/  catalogo/  automatizaciones/  perfil/
    │   │   │   ├── layout.tsx                    ← + pantalla de "cuenta pendiente"
    │   │   │   ├── loading.tsx · error.tsx · not-found.tsx
    │   │   ├── actions/{oportunidades,crm}.ts    ← Server Actions
    │   │   ├── api/agenda.ics/route.ts           ← exportación a calendario
    │   │   ├── api/webhooks/lead/route.ts        ← email de bienvenida de los leads web
    │   │   ├── auth/actions.ts · auth/confirmar/ ← login, recuperar contraseña
    │   │   ├── login/  recuperar/  nueva-contrasena/
    │   └── components/
    └── .env.local.example
```

## Flujo de datos

```
Visitante ──POST──► landing/index.html ──anon key──► Supabase
                                                       │ RLS: anon solo INSERT
                                                       ▼
                                   oportunidades ──trigger──► empresas + contactos
                                                       ▲                + interacciones
                                                       │ RLS: authenticated
Comercial ──login──► CRM Next.js ──cookie de sesión────┘
                          ▲
                          └── pg_net (tras cada lead web) ──► /api/webhooks/lead ──► Resend
```

---

## Paso 1 — Base de datos

En Supabase → **SQL Editor**, ejecuta las cuatro migraciones **en orden y cada una en su propia consulta**:

1. `20260918120000_create_oportunidades.sql`
2. `20260923090000_ampliar_enum_estado.sql` — **sola**. Postgres no permite añadir un valor a un `enum` y usarlo en la misma transacción; si la juntas con otra cosa falla con el error `55P04`.
3. `20260923091000_crm_completo.sql` — crea las otras 10 tablas, triggers, vistas y RLS. Es idempotente y migra los datos que ya existieran.
4. `20260930100000_seguridad_y_antispam.sql` — perfiles activos, roles, límites de envío y aviso al CRM de cada lead web. Al terminar muestra el `webhook_secret` que va en Vercel (ver `MIGRACION-V3.md`).

Comprobación:

```sql
select
  (select count(*) from unnest(enum_range(null::public.estado_oportunidad))) as fases,     -- 6
  (select count(*) from public.empresas)  as empresas,
  (select count(*) from public.contactos) as contactos,
  (select count(*) from public.perfiles)  as perfiles;   -- = usuarios en Authentication
```

### Por qué el modelo de seguridad es así

La `ANON_KEY` va escrita en el HTML público —cualquiera puede leerla en el inspector—. Lo que protege los datos **no es la clave, es RLS**:

| Rol | Tabla `oportunidades` | Resto de tablas |
|---|---|---|
| `anon` (landing) | solo `INSERT` de los 5 campos del formulario, con límite de frecuencia | sin acceso |
| cuenta sin activar | nada | nada (solo ve su propio perfil) |
| comercial activo | `SELECT`, `INSERT`, `UPDATE` | lectura y escritura del trabajo diario |
| admin activo | igual que comercial | además: catálogo, plantillas, reglas y gestión del equipo |

Tener una cuenta en Supabase Auth **no basta**: RLS exige un perfil con `activo = true`, y las cuentas nuevas nacen desactivadas. Un trigger impide que nadie cambie su propio rol o estado.

Por eso el `insert()` de la landing **no lleva `.select()`**: pedir la fila de vuelta violaría RLS. Y no hay policy de `DELETE` sobre oportunidades: los leads no se borran.

La landing escribe en `empresas`, `contactos` e `interacciones` **sin tener permiso sobre ellas**: lo hace el trigger `normalizar_lead`, que corre como `security definer`.

## Paso 2 — Crear el usuario del CRM

Supabase → **Authentication** → **Users** → **Add user**. Marca el email como confirmado. El registro público debe estar desactivado (Authentication → Sign In / Providers → "Allow new users to sign up"). El perfil en la tabla `perfiles` se crea solo, por trigger, **desactivado**.

El primer admin se activa por SQL:

```sql
update public.perfiles set rol = 'admin', activo = true where email = 'tu-email@ejemplo.com';
```

A partir de ahí, un admin activa al resto desde **Mi perfil → Equipo**.

## Paso 3 — Landing en local

La landing ya no se abre directamente: se **compila** (Tailwind, fuentes y supabase-js pasan a servirse desde nuestro dominio).

```bash
cd landing
npm install
SUPABASE_URL=https://TU_PROYECTO.supabase.co SUPABASE_ANON_KEY=tu_clave npm run dev   # http://localhost:3000
```

Sin las dos variables también compila, pero el formulario no enviará.

> **Todo el formulario vive en `index.html`**: marcado, IDs y lógica de envío. No hay `app.js` ni `styles.css` separados. Si alguien extrae la lógica a otro archivo, tiene que mantener los 13 IDs que usa el script (`audit-form`, `full-name`, `company`, `email`, `phone`, `details`, `submit-btn`, `submit-label`, `submit-spinner`, `submit-arrow`, `form-feedback`, `form-error`, `form-error-text`).
>
> Los iconos son SVG escritos en el propio HTML (de Lucide), y cualquier clase de Tailwind nueva que se añada a un `.html` se recoge sola en el siguiente build. Los scripts en línea están protegidos por una Content-Security-Policy que `build.js` recalcula en cada build: no hace falta tocarla al editar el script.

## Paso 4 — CRM en local

```bash
cd crm
cp .env.local.example .env.local   # rellena los valores
npm install
npm run dev                        # http://localhost:3000
```

Antes de cada push, `npm run build`: ejecuta exactamente lo mismo que Vercel.

---

## Despliegue en Vercel

**Dos proyectos distintos** sobre el mismo repositorio, cada uno con su *Root Directory*.

### Proyecto 1 — `agussolve-landing`

| Ajuste | Valor |
|---|---|
| Framework Preset | **Other** |
| Root Directory | `landing` |
| Build / Output | los lee de `vercel.json` (`npm run build` → `dist/`). Sin "Override" en el panel |

| Variable | Valor |
|---|---|
| `SUPABASE_URL` | `https://TU_PROYECTO.supabase.co` |
| `SUPABASE_ANON_KEY` | clave `anon` / `publishable` |

Un HTML estático no puede leer `process.env`. `build.js` corre en el build, lee estas dos variables y escribe `dist/config.js` con `window.AGUSSOLVE_CONFIG`, que el `index.html` carga antes de su script. Si faltan en Vercel, **el build falla a propósito** en vez de publicar un formulario que no puede enviar. Además compila Tailwind, copia supabase-js, rellena los datos de `datos-empresa.json` en las páginas legales y añade la Content-Security-Policy.

Sin prefijo `NEXT_PUBLIC_`: este proyecto no es Next.js.

### Proyecto 2 — `agussolve-crm`

| Ajuste | Valor |
|---|---|
| Framework Preset | **Next.js** |
| Root Directory | `crm` |
| Node.js | 20.x |

| Variable | Valor | |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://TU_PROYECTO.supabase.co` | obligatoria |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clave `anon` / `publishable` | obligatoria |
| `RESEND_API_KEY` | clave de resend.com | opcional |
| `RESEND_FROM` | `AgusSolve <onboarding@resend.dev>` | opcional |
| `WEBHOOK_SECRET` | el que muestra la migración 004 | opcional: activa el email de bienvenida de los leads web |
| `NEXT_PUBLIC_SITE_URL` | `https://agussolve-crm.vercel.app` | recomendada: enlace de recuperar contraseña |

Las de Supabase **llevan** `NEXT_PUBLIC_` porque el login corre en el navegador. Las de Resend **no**: son secretas y solo deben existir en el servidor. Sin Resend, las reglas de email se ejecutan en modo simulación y la interfaz lo avisa.

> ⚠️ **No añadas `SUPABASE_SERVICE_ROLE_KEY` a ningún proyecto.** Se salta RLS por completo y el CRM no la necesita.

La región de las funciones está fijada a `fra1` en `crm/src/app/(panel)/layout.tsx`. Si tu proyecto de Supabase no está en Europa (Project Settings → General → Region), cámbiala a `iad1`.

### Después de desplegar

Supabase → **Authentication** → **URL Configuration** → la URL del CRM en *Site URL*, y `https://agussolve-crm.vercel.app/**` en *Redirect URLs* (lo usa "¿Has olvidado tu contraseña?"). Solo la del CRM: la landing no usa autenticación. La plantilla recomendada del email de recuperación está en `MIGRACION-V3.md`.

> La landing **no enlaza al CRM**, a propósito. Una web pública de captación no debe exponer la herramienta interna del equipo.

---

## Decisiones técnicas para la defensa

- **Server Components para leer, Server Actions para escribir.** El navegador del CRM nunca habla con Postgres directamente.
- **Actualización optimista.** Al mover una tarjeta, la UI se repinta al instante y solo se revierte si la Server Action falla.
- **Accesibilidad.** El drag & drop no funciona con teclado, así que cada tarjeta lleva un `<select>` con las 6 fases que dispara la misma acción. La barra lateral se despliega también con el tabulador (`focus-within`).
- **La lógica de negocio vive en la base de datos.** El valor de una oportunidad lo recalcula un trigger al tocar sus líneas de servicio; `valor_ponderado` es una columna generada. Ninguno se escribe a mano, así que no pueden desincronizarse.
- **La landing no conoce el modelo relacional.** Inserta una fila plana y el trigger `normalizar_lead` la reparte. El esquema puede cambiar sin volver a desplegar la web pública.
- **Enums en Postgres, no texto libre.** Un estado inválido no puede llegar a guardarse.
- **Validación en tres capas.** Cliente (UX), TypeScript, y `CHECK` + enum + RLS en Postgres, que es la que manda.
- **Las automatizaciones nunca bloquean.** Si una regla falla, se registra y se muestra, pero la operación del comercial sigue adelante.
- **Una sola consulta de sesión por petición.** `sesionActual()` va envuelta en `cache()` de React, así layout y página comparten el resultado.
- **Defensa en profundidad.** Los permisos se comprueban en la interfaz (botones ocultos), en las Server Actions (`esAdmin`) y, sobre todo, en Postgres (RLS + triggers). Aunque alguien se salte las dos primeras, la tercera no se puede saltar con la clave pública.
- **Zona horaria explícita.** Vercel ejecuta en UTC; todas las fechas se muestran e interpretan en `Europe/Madrid` (`lib/formato.ts`), incluido el cambio de hora.
- **El webhook sin `service_role`.** La base de datos avisa al CRM con `pg_net`; el CRM responde llamando a dos funciones protegidas por un secreto compartido, con la clave pública. Nunca hace falta una clave que se salte RLS.
- **La landing sin terceros.** Estilos compilados, fuentes y librerías servidas desde el propio dominio, iconos SVG en línea y CSP estricta: ni Google Fonts ni CDNs ven la IP del visitante, y no hay cookies que obliguen a mostrar un banner.

## Módulo de RRHH

Arriba a la derecha, el selector **Oportunidades | RRHH** cambia de módulo (y la barra lateral). Requiere la migración `20261001100000_rrhh.sql`.

| Pantalla | Quién | Qué hace |
|---|---|---|
| Resumen RRHH | admin | Cifras del equipo y tabla "Necesita atención" (vacaciones por aprobar, check de inicio, nóminas sin firmar, evaluaciones pendientes) |
| Empleados y ficha | admin | Alta con foto, puesto y cuenta del CRM vinculada; editar; ver todo |
| Horarios | admin | Quién está trabajando, horas del día y la semana, aprobar vacaciones |
| Selección | admin | Candidatos por fase con su CV. **Contratar** crea la ficha con `nombre.apellido@agussolve.com` y el check de inicio |
| Evaluaciones | admin | Nota del 1 al 5 y comentario por trimestre, últimos 4 trimestres |
| Nóminas | admin | Subir el PDF de cada mes y ver cuáles están firmadas |
| Mi espacio | todos | Su propia ficha: fichar, pedir vacaciones, ver evaluaciones y firmar nóminas |

- **Archivos privados.** Fotos, CV y nóminas van al bucket `rrhh` de Supabase Storage, que es privado: el CRM genera enlaces que caducan en 1 hora. Se suben directamente desde el navegador (Vercel no acepta más de 4,5 MB por petición).
- **Firma.** El trabajador dibuja su firma; el navegador la estampa en el PDF con `pdf-lib` y sube el PDF firmado a su carpeta. La hora y el autor de la firma los pone Postgres.
- **Fichajes.** La hora la pone la base de datos, no el ordenador del trabajador. Solo un admin puede corregir un fichaje.
- **Permisos en Postgres.** Un comercial solo ve su propia ficha (RLS con `mi_empleado_id()`); los candidatos solo los ve un admin; nadie aprueba sus propias vacaciones.

## Si sobra tiempo

- **Realtime** en el Kanban, para que dos comerciales vean los cambios del otro en vivo.
- **Archivar** oportunidades y **historial de fases** (cuándo pasó cada una de fase a fase).
- **Búsqueda global** y exportación a CSV.
- **Dominio propio** para las dos webs (y verificarlo en Resend para que el email de bienvenida llegue a cualquier dirección).
- Subir a **Next.js 16** (LTS activa). La 15.5 está en mantenimiento y recibe parches de seguridad.
