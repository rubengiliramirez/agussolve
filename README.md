# AgusSolve — Arquitectura funcional

Proyecto final de DAM. Dos aplicaciones desplegadas por separado contra una única base de datos Supabase.

```
agussolve/
├── supabase/migrations/
│   ├── 20260918120000_create_oportunidades.sql   ← 1º: tabla base
│   ├── 20260923090000_ampliar_enum_estado.sql    ← 2º: SOLO, en su propia consulta
│   └── 20260923091000_crm_completo.sql           ← 3º: modelo relacional completo
├── landing/                                      ← Proyecto Vercel #1 (estático)
│   ├── index.html                                ← página + lógica del formulario
│   ├── generate-config.js                        ← inyecta las claves en el build
│   ├── vercel.json
│   └── package.json
└── crm/                                          ← Proyecto Vercel #2 (Next.js 14)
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
    │   │   │   ├── agenda/  informes/  automatizaciones/
    │   │   │   ├── layout.tsx
    │   │   │   └── loading.tsx
    │   │   ├── actions/{oportunidades,crm}.ts    ← Server Actions
    │   │   ├── api/agenda.ics/route.ts           ← exportación a calendario
    │   │   ├── auth/actions.ts
    │   │   └── login/page.tsx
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
```

---

## Paso 1 — Base de datos

En Supabase → **SQL Editor**, ejecuta las tres migraciones **en orden y cada una en su propia consulta**:

1. `20260918120000_create_oportunidades.sql`
2. `20260923090000_ampliar_enum_estado.sql` — **sola**. Postgres no permite añadir un valor a un `enum` y usarlo en la misma transacción; si la juntas con otra cosa falla con el error `55P04`.
3. `20260923091000_crm_completo.sql` — crea las otras 10 tablas, triggers, vistas y RLS. Es idempotente y migra los datos que ya existieran.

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
| `anon` (landing) | solo `INSERT`, y solo con `estado = 'nuevo_lead'` | sin acceso |
| `authenticated` (CRM) | `SELECT`, `INSERT`, `UPDATE` | lectura y escritura |

Por eso el `insert()` de la landing **no lleva `.select()`**: pedir la fila de vuelta violaría RLS. Y no hay policy de `DELETE` sobre oportunidades: los leads no se borran.

La landing escribe en `empresas`, `contactos` e `interacciones` **sin tener permiso sobre ellas**: lo hace el trigger `normalizar_lead`, que corre como `security definer`.

## Paso 2 — Crear el usuario del CRM

Supabase → **Authentication** → **Users** → **Add user**. Marca el email como confirmado. No hay registro público. El perfil en la tabla `perfiles` se crea solo, por trigger.

## Paso 3 — Landing en local

Sírvela por HTTP; abrirla con `file://` rompe la petición por CORS:

```bash
cd landing
npx serve .
```

Para pruebas locales, edita `SUPABASE_URL` y `SUPABASE_ANON_KEY` en el bloque `<script>` final de `index.html`.

> **Todo el formulario vive en `index.html`**: marcado, IDs y lógica de envío. No hay `app.js` ni `styles.css` separados; los estilos llegan por el CDN de Tailwind y los iconos por el de Lucide. Si alguien extrae la lógica a otro archivo, tiene que mantener los 13 IDs que usa el script (`audit-form`, `full-name`, `company`, `email`, `phone`, `details`, `submit-btn`, `submit-label`, `submit-spinner`, `submit-arrow`, `form-feedback`, `form-error`, `form-error-text`).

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
| Build / Output | los lee de `vercel.json` |

| Variable | Valor |
|---|---|
| `SUPABASE_URL` | `https://TU_PROYECTO.supabase.co` |
| `SUPABASE_ANON_KEY` | clave `anon` / `publishable` |

Un HTML estático no puede leer `process.env`. `generate-config.js` corre en el build, lee estas dos variables y escribe `config.js` con `window.AGUSSOLVE_CONFIG`, que el `index.html` carga antes de su script. Si faltan, **el build falla a propósito** en vez de publicar un formulario que no puede enviar. `config.js` está en `.gitignore`.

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

Las de Supabase **llevan** `NEXT_PUBLIC_` porque el login corre en el navegador. Las de Resend **no**: son secretas y solo deben existir en el servidor. Sin Resend, las reglas de email se ejecutan en modo simulación y la interfaz lo avisa.

> ⚠️ **No añadas `SUPABASE_SERVICE_ROLE_KEY` a ningún proyecto.** Se salta RLS por completo y el CRM no la necesita.

La región de las funciones está fijada a `fra1` en `crm/src/app/(panel)/layout.tsx`. Si tu proyecto de Supabase no está en Europa (Project Settings → General → Region), cámbiala a `iad1`.

### Después de desplegar

Supabase → **Authentication** → **URL Configuration** → añade la URL del CRM en *Site URL* y *Redirect URLs*. Solo la del CRM: la landing no usa autenticación.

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

## Si sobra tiempo

- **Realtime** en el Kanban, para que dos comerciales vean los cambios del otro en vivo.
- **Pantalla de catálogo** para editar precios de servicios; hoy solo se hace por SQL.
- Prerrellenar el precio unitario con el `precio_base` del servicio al añadirlo a una oportunidad.
