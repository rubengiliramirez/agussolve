# AgusSolve — Arquitectura funcional

Proyecto final de DAM. Dos aplicaciones desplegadas por separado contra una única base de datos Supabase.

```
agussolve/
├── supabase/migrations/
│   └── 20260918120000_create_oportunidades.sql   ← ejecutar PRIMERO
├── landing/                                      ← Proyecto Vercel #1 (estático)
│   ├── index.html
│   ├── generate-config.js
│   ├── vercel.json
│   └── package.json
└── crm/                                          ← Proyecto Vercel #2 (Next.js)
    ├── tailwind.config.ts
    ├── src/
    │   ├── middleware.ts
    │   ├── types/database.ts
    │   ├── lib/supabase/{server,client,middleware}.ts
    │   ├── app/{layout,page,actions}.tsx|ts
    │   ├── app/login/page.tsx
    │   ├── app/auth/actions.ts
    │   └── components/{KanbanBoard,LeadCard,MetricsBento}.tsx
    └── .env.local.example
```

## Flujo de datos

```
Visitante ──POST──► landing/index.html ──anon key──► Supabase
                                                       │ RLS: anon solo INSERT
                                                       ▼
                                            tabla `oportunidades`
                                                       ▲
                                                       │ RLS: authenticated SELECT/UPDATE
Comercial ──login──► CRM Next.js ──cookie de sesión────┘
```

---

## Paso 1 — Base de datos

1. Supabase Dashboard → **SQL Editor** → **New query**.
2. Pega el contenido de `supabase/migrations/20260918120000_create_oportunidades.sql` y pulsa **Run**.
3. Comprueba en **Table Editor** que existe `oportunidades` con el candado de RLS activo.

El script crea: el enum `estado_oportunidad` con las 4 fases, la tabla, índices, trigger de `fecha_actualizacion` y las policies de RLS.

### Por qué el modelo de seguridad es así

La `ANON_KEY` va escrita en el HTML público —cualquiera puede leerla en el inspector—. Lo que protege los datos **no es la clave, es RLS**:

| Rol | INSERT | SELECT | UPDATE | DELETE |
|---|---|---|---|---|
| `anon` (landing) | ✅ solo con `estado = 'nuevo_lead'` | ❌ | ❌ | ❌ |
| `authenticated` (CRM) | ✅ | ✅ | ✅ | ❌ |

Sin la policy de SELECT para `anon`, un atacante con la clave pública no puede listar tus leads. Por eso el `insert()` de la landing **no lleva `.select()`**: pedir la fila de vuelta violaría RLS y devolvería error.

## Paso 2 — Crear el usuario del CRM

Supabase → **Authentication** → **Users** → **Add user** → *Create new user*. Marca el email como confirmado. No hay registro público en el CRM.

## Paso 3 — Landing en local

Sirve la carpeta con cualquier servidor estático (abrir el archivo con `file://` rompe la petición por CORS):

```bash
cd landing
python3 -m http.server 5500
```

Para pruebas locales, edita las constantes `SUPABASE_URL` y `SUPABASE_ANON_KEY` del bloque `<script>` al final de `index.html`.

## Paso 4 — CRM en local

```bash
cd crm
cp .env.local.example .env.local   # rellena los dos valores
npm install
npm run dev                        # http://localhost:3000
```

---

## Despliegue en Vercel

Son **dos proyectos distintos** apuntando al mismo repositorio, cada uno con su *Root Directory*.

### Proyecto 1 — `agussolve-landing`

| Ajuste | Valor |
|---|---|
| Framework Preset | **Other** |
| Root Directory | `landing` |
| Build Command | `node generate-config.js` |
| Output Directory | `.` |
| Install Command | *(vacío)* |

**Variables de entorno** (Settings → Environment Variables), marcadas en *Production*, *Preview* y *Development*:

| Nombre | Valor |
|---|---|
| `SUPABASE_URL` | `https://TU_PROYECTO.supabase.co` |
| `SUPABASE_ANON_KEY` | tu clave `anon` / `publishable` |

> **Aquí está el detalle importante.** Un HTML estático no puede leer `process.env` en el navegador. Por eso `generate-config.js` se ejecuta durante el build, lee esas dos variables y escribe un `config.js` con `window.AGUSSOLVE_CONFIG`. El `index.html` lo carga antes de su propio script y, si existe, tiene prioridad sobre las constantes escritas a mano. `config.js` está en `.gitignore`: nunca se commitea.
>
> Estas variables **no** llevan el prefijo `NEXT_PUBLIC_` porque este proyecto no es Next.js.

### Proyecto 2 — `agussolve-crm`

| Ajuste | Valor |
|---|---|
| Framework Preset | **Next.js** (autodetectado) |
| Root Directory | `crm` |
| Build Command | `next build` (por defecto) |
| Node.js Version | 20.x |

**Variables de entorno**:

| Nombre | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://TU_PROYECTO.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | tu clave `anon` / `publishable` |

El prefijo `NEXT_PUBLIC_` es obligatorio: sin él, Next.js no las incluye en el bundle del navegador y el cliente de `@supabase/ssr` recibe `undefined` en el login.

> ⚠️ **No añadas `SUPABASE_SERVICE_ROLE_KEY` a ninguno de los dos proyectos.** Esa clave se salta RLS por completo. El CRM no la necesita: lee con la sesión del usuario y RLS hace el filtrado.

### Después de desplegar

1. Copia la URL del CRM (`https://agussolve-crm.vercel.app`).
2. Supabase → **Authentication** → **URL Configuration** → añade esa URL en *Site URL* y en *Redirect URLs*.
3. Supabase → **Project Settings** → **API** → **CORS**: la URL de la landing debe estar permitida (por defecto Supabase acepta cualquier origen, así que normalmente no hay que tocar nada).
4. En `index.html`, cambia el enlace *"Acceder al CRM"* de la cabecera (`href="#"`) por la URL real del CRM.

---

## Decisiones técnicas para la defensa

- **Server Components para leer, Server Actions para escribir.** El navegador nunca habla con Postgres directamente en el CRM; `actualizarEstadoOportunidad` se ejecuta en el servidor, revalida el estado contra una lista blanca y llama a `revalidatePath('/')`.
- **Actualización optimista.** Al arrastrar una tarjeta, la UI se repinta al instante y solo se revierte si la Server Action devuelve error. La percepción de velocidad no depende de la latencia de red.
- **Accesibilidad.** El drag & drop no es operable por teclado, así que cada tarjeta lleva además un `<select>` con las 4 fases que dispara exactamente la misma acción.
- **Enum en la base de datos, no texto libre.** Postgres rechaza cualquier estado fuera de las 4 fases; el error no puede llegar a producción.
- **Validación en tres capas.** Cliente (UX), TypeScript (`esEstadoValido`), y `CHECK` + enum + RLS en Postgres (la que realmente manda).
- **Sin policy de DELETE.** Los leads no se borran. Sin policy, ni siquiera un usuario autenticado puede eliminarlos.

## Cosas que podrías añadir si te sobra tiempo

- Realtime: `supabase.channel('oportunidades').on('postgres_changes', …)` en `KanbanBoard` para que dos comerciales vean los cambios del otro en vivo.
- Columna `valor_estimado` (está comentada en la migración) para recuperar los importes € del mockup del Kanban.
- Tabla `actividades` con histórico de cambios de fase, alimentada por un trigger.
