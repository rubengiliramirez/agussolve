# Fase 1 · Análisis y modelo de datos
**Ventas, Facturación y finanzas, y Asistente IA para AgusSolve CRM**
28/10/2026 · **Aprobada** el 28/10/2026 con todas las opciones recomendadas (DV1–DV16).

> **Cambios tras la aprobación** (fase 2):
> - De las capturas de Odoo 19: líneas de tipo *sección* y *nota*, condiciones de pago en días (`dias_pago`), fecha de entrega prevista y estado de facturación del pedido (*Nada que facturar / A facturar / Facturado en parte / Facturado*).
> - `facturas.num_registro`: posición en la cadena de huellas. La hora de registro se toma después de conseguir el turno, así el orden nunca se cruza aunque se emita a la vez.
> - Un pedido no tiene líneas propias: usa las del presupuesto aceptado (DV4). Para facturar una parte se indica un porcentaje.
> - RRHH (rol `rrhh`) puede dar acceso a cuentas nuevas solo como «empleado»; los demás roles los da el administrador.

---

## 0. Antes de empezar

- **Faltan archivos en tu carpeta.** En `agussolve-proyecto` no están `supabase/migrations/` (las 13 migraciones) ni `crm/.env.local.example`. Siguen en git, así que se recuperan sin perder nada. Desde la raíz del proyecto:
  `git restore supabase crm/.env.local.example`
  La fase 2 añade migraciones en esa carpeta, así que necesito que exista.
- **Capturas de Odoo 19.** No llegaron adjuntas. Si me las pasas, ajusto la estructura de las pantallas (fase 3 en adelante). Al modelo de datos no le afectan.
- **Matriz de roles.** Lo que sigue es mi propuesta. Si tu prompt trae otra matriz y no coincide, mándamela y aplico la tuya tal cual.

---

## 1. Qué hay en el repositorio

| Pieza | Situación actual |
|---|---|
| Framework | Next.js 15.5 (App Router) con React 19 y TypeScript. Tailwind 3. Usa `recharts` para los gráficos y `pdf-lib` para los PDF. |
| Estructura | `crm/` es el panel en Next. `landing/` es la web estática con su formulario de leads. `supabase/migrations/` tiene 13 migraciones SQL numeradas. |
| Llamadas a Supabase | `lib/supabase/server.ts` crea el cliente con la clave anónima y la sesión de las cookies, así que RLS decide qué se ve. `lib/sesion.ts` → `sesionActual()` lo cachea por petición. `client.ts` es el cliente del navegador. `admin.ts` usa la clave de servidor solo para crear cuentas y restablecer contraseñas. |
| Escrituras | Server Actions en `app/actions/{oportunidades,crm,rrhh}.ts`. Devuelven `Resultado {ok, error, mensaje, credenciales?, aviso?, href?}` y llaman a `revalidatePath`. |
| Autenticación | Supabase Auth. `middleware.ts` → `lib/supabase/middleware.ts` protege todas las rutas salvo `/login`, `/recuperar` y `/auth`, obliga a cambiar la contraseña temporal y limita a un `empleado` a `/rrhh` y `/perfil`. |
| Layout y selector | `app/(panel)/layout.tsx` monta la `Sidebar` (las secciones dependen del módulo) y el `SelectorModulo` (arriba a la derecha). Los módulos se definen en el array `MODULOS` de `SelectorModulo.tsx`. `IconoModuloFacturacion` ya existe en `iconos.tsx`. |
| Componentes reutilizables | `ui.tsx`: `Tarjeta`, `TituloSeccion`, `CabeceraPagina`, `Metrica`, `Chip`, `Vacio`, `Campo`, `claseInput`, `claseBoton`, `claseBotonSec`, `Paginacion`.<br>`FormularioModal` (modal con Server Action y panel de resultado), `SubidaArchivo`, `ListaTareas`, `KanbanBoard` y los gráficos `chart.tsx` y `graficos-*`. |
| Formato | `lib/formato.ts` con la zona `Europe/Madrid`. `euros()` agrupa los miles («1.850 €») pero redondea a 0 decimales, y en una factura hacen falta dos («1.850,00 €»). `fechaCorta()` da «30 sept 2026» y el formato pedido es «30/09/2026». Las dos cosas se corrigen en la fase 2. |
| Linter | **No hay.** No existe configuración de ESLint ni script `lint`, y el criterio de aceptación pide que el linter pase. Además `next lint` está en desuso desde Next 15.5. |

## 2. Paleta

Los tokens están en **`crm/tailwind.config.ts`**, que traduce `DESIGN.md`: `surface-*`, `primary*`, `secondary*`, `tertiary*`, `error*`, `outline*` y los alias `brand-navy`, `brand-teal`, `brand-emerald`, `brand-emerald-tint` y `brand-slate`. Los gráficos usan su propia paleta, ya validada, en `lib/colores-grafico.ts`.

En la paleta **no hay un token de aviso (ámbar)**. Hoy se cuelan colores fuera de los tokens:
- `bg-amber-*` y `bg-slate-400` en `COLUMNAS_PIPELINE`.
- `#fdf3dc`, `#7a5200` y `#c25a00` en `rrhh/page.tsx`.

En los módulos nuevos **solo se usarán tokens**, con esta correspondencia de estados:

| Estado | Clases (tokens existentes) |
|---|---|
| Borrador | `bg-surface-container text-on-surface-variant` |
| Enviado / Emitida / Pendiente | `bg-primary-fixed text-on-primary-fixed` |
| Aceptado / Cobrada / Conciliado | `bg-brand-emerald-tint text-on-secondary-fixed-variant` |
| Cobro parcial | `bg-secondary-container/40 text-on-secondary-container` |
| Vencida / Rechazado / Error | `bg-error-container text-on-error-container` |
| Caducado / Cancelado / Anulada | `bg-surface-container-highest text-on-surface-variant` |
| Aviso de simulación (sin alarma) | `bg-surface-container-low text-on-surface-variant` con borde `outline-variant` |

Los hex que ya hay en RRHH se pasan a tokens en el bloque C de RRHH, no ahora.

## 3. Patrones que se copian

- **De Oportunidades:**
  - Listado paginado con `POR_PAGINA`, filtros en `searchParams` y `comprobar()`.
  - Ficha `[id]/page.tsx` con tarjetas.
  - Alta en `FormularioModal`.
  - Líneas de servicio (`LineasServicio`) con un trigger que recalcula el total.
  - Vistas SQL para informes (`vista_*`).
- **De RRHH:**
  - Las reglas las decide la base de datos (triggers `security definer`).
  - Tablas de historial de solo lectura con los permisos de escritura revocados.
  - Funciones RPC para las operaciones atómicas (`fichar`, `contratar_candidato`).
  - Confirmación en dos pasos.
  - `<details>` para el contenido secundario.
  - Bucket privado con políticas por carpeta.
- **Migraciones:** idempotentes, numeradas, con `not valid` cuando ya hay datos antiguos y un `SELECT` de comprobación al final.

## 4. Stack: confirmación y avisos

| Pieza | Estado |
|---|---|
| Next 15 + Supabase + Vercel | Confirmado. Sin cambios de base. |
| Agente | Claude a través de OpenRouter, con las variables `OPENROUTER_API_KEY` y `OPENROUTER_MODEL` (solo en el servidor y sin el prefijo `NEXT_PUBLIC_`). Prompts en `lib/agente/prompts/`.<br>**Propuesta:** `@langchain/openai` (`ChatOpenAI` con `baseURL` de OpenRouter) más `bindTools` con esquemas `zod`, y **un bucle propio de 5 iteraciones como máximo**, sin AgentExecutor ni LangGraph. Así la confirmación de una escritura puede cortar el bucle y el código cabe en una pantalla para defenderlo.<br>No veo motivo fuerte para salirse de LangChain. |
| Permisos del agente | Cada herramienta se ejecuta con `createSupabaseServerClient()`, es decir, con la sesión del usuario y nunca con `admin.ts`. Hay dos barreras: (1) al modelo solo se le ofrecen las herramientas que permite el rol; (2) aunque pidiera otra, RLS devuelve cero filas. |
| Dependencias nuevas | `zod`, `@langchain/openai` y `@langchain/core` (fase 7); `qrcode` (fase 4); `eslint` y `eslint-config-next` (fase 2); `exceljs` o solo CSV (fase 6).<br>Compruebo versión y licencia justo antes de instalar cada una. El paquete `xlsx` de npm está anticuado, así que no lo usaría. |
| Fuera de alcance | Pasarelas de pago, SEPA, Open Banking, eIDAS, envío real a la AEAT (Veri\*factu), XAdES, APIs de Sage, Holded, QuickBooks o SAP, calendarios externos, SMTP y correo de terceros, y transcripción de audio.<br>No se añade código ni dependencias para nada de esto. Donde haga falta, se muestra el aviso «Simulación: …». |
| Correo | `lib/email.ts` ya envía con Resend (bienvenida de leads), y eso **se deja como está**. Los recordatorios de cobro nuevos **no envían nada**: preparan el texto y se marcan como enviados a mano (decisión DV8). |

## 5. Roles y permisos (propuesta)

Roles: `admin`, `comercial`, **`administracion`** (nuevo), **`rrhh`** (nuevo) y `empleado` (ya existe, solo su espacio de RRHH).

Leyenda: **E** = lee y escribe · **L** = solo lee · **P** = solo lo suyo · — = sin acceso

| Área | admin | comercial | administración | rrhh | empleado |
|---|---|---|---|---|---|
| Oportunidades, empresas, contactos, agenda | E | E | L (y edita los datos fiscales de empresas) | — | — |
| Productos e impuestos | E | L | E | — | — |
| Presupuestos y pedidos | E | E | L | — | — |
| Facturas emitidas | E | L (para saber si el cliente ha pagado) | E | — | — |
| Cobros, recordatorios | E | L | E | — | — |
| Banco, conciliación, proveedores, gastos | E | — | E | — | — |
| Informes de ventas | E | L | L | — | — |
| Informes financieros y exportaciones | E | — | E | — | — |
| Series, datos del emisor, roles | E | — | L | — | — |
| RRHH: gestión del equipo | E | — | — | E | — |
| RRHH: mi espacio (fichar, vacaciones, nóminas propias) | — (el admin no tiene ficha) | P | P | P | P |
| Asistente IA | E | E (sus permisos) | E (sus permisos) | E (sus permisos) | E (solo su RRHH) |
| Registro del agente | todo | P | P | P | P |

Cómo se aplica:
- **En SQL:** una función `mi_rol()` y políticas legibles, por ejemplo `using (mi_rol() in ('admin','administracion'))`.
- **RRHH:** `es_admin()` se sustituye por `es_gestor_rrhh()` (admin o rrhh) en las políticas y en los triggers de 005 a 013.
- **Rutas:** el middleware pasa de la regla suelta del `empleado` a un mapa «prefijo de ruta → roles».
- **Pantallas:** el selector y la barra lateral solo muestran los módulos permitidos.
- Un `rrhh` con ficha propia no puede aprobar sus vacaciones ni evaluarse a sí mismo; los triggers actuales ya lo impiden.

## 6. Modelo de datos

### 6.1 Qué se reutiliza y qué se crea

| Entidad del prompt | Propuesta |
|---|---|
| Cliente | **Se reutiliza `empresas`** (ya tiene `cif`) más `contactos`. Se añaden `codigo_postal`, `provincia`, `email_facturacion`, `dias_pago` (30 por defecto) y `forma_pago_habitual`. |
| `productos` | **DV1**. Opción A: ampliar `servicios` y llamarlo «Productos» en pantalla. Opción B: tabla nueva y migrar los datos. |
| `actividades` | **Ya existe** como `tareas` (llamada, reunión, seguimiento…) más `interacciones` (lo que ya ha pasado). Se añaden `presupuesto_id` y `factura_id` a las dos, y `duracion_minutos` a `tareas`. No se crea una tabla nueva (DV2). |
| `proveedores` | No existe: se crea. |
| `datos_emisor` | **No está en la lista del prompt, pero hace falta.** Es la fila única con los datos fiscales de AgusSolve que se imprimen en la factura. Hoy solo están en `landing/datos-empresa.json`. |
| Resto | Tablas nuevas, tal y como aparecen en los diagramas. |

### 6.2 Vista general

```mermaid
erDiagram
  EMPRESAS ||--o{ CONTACTOS : "tiene"
  EMPRESAS ||--o{ OPORTUNIDADES : "genera"
  EMPRESAS ||--o{ PRESUPUESTOS : "recibe"
  OPORTUNIDADES |o--o{ PRESUPUESTOS : "origina"
  PRESUPUESTOS ||--|{ PRESUPUESTO_LINEAS : "contiene"
  PRESUPUESTOS ||--o| ACEPTACIONES : "se firma en"
  PRESUPUESTOS ||--o| PEDIDOS_VENTA : "se convierte en"
  PEDIDOS_VENTA ||--o{ FACTURAS : "se factura en"
  SERIES_FACTURA ||--o{ FACTURAS : "numera"
  FACTURAS ||--|{ FACTURA_LINEAS : "contiene"
  FACTURAS ||--o{ COBROS : "se cobra con"
  FACTURAS |o--o{ FACTURAS : "rectifica o abona"
  FACTURAS ||--o{ RECORDATORIOS_COBRO : "se reclama con"
  EMPRESAS ||--o{ SUSCRIPCIONES : "contrata"
  SUSCRIPCIONES ||--o{ CONSUMOS : "acumula"
  SUSCRIPCIONES |o--o{ FACTURAS : "se factura en"
  FACTURAS |o--o{ CONSUMOS : "incluye"
  MOVIMIENTOS_BANCO |o--o{ COBROS : "concilia"
  PROVEEDORES ||--o{ FACTURAS_RECIBIDAS : "emite"
  MOVIMIENTOS_BANCO |o--o{ FACTURAS_RECIBIDAS : "paga"
  PRODUCTOS ||--o{ PRESUPUESTO_LINEAS : "se usa en"
  PRODUCTOS ||--o{ SUSCRIPCIONES : "se usa en"
  TIPOS_IMPUESTO ||--o{ PRODUCTOS : "grava"
  PERFILES ||--o{ AGENTE_CONVERSACIONES : "abre"
  AGENTE_CONVERSACIONES ||--o{ AGENTE_MENSAJES : "contiene"
  AGENTE_CONVERSACIONES ||--o{ AGENTE_REGISTROS : "deja"
  OPORTUNIDADES ||--o{ PUNTUACIONES_LEAD : "se puntua"
  CORREOS_ENTRANTES }o--o| OPORTUNIDADES : "se vincula a"
  TAREAS }o--o| PRESUPUESTOS : "actividad de"
  INTERACCIONES }o--o| FACTURAS : "actividad de"
```

Cardinalidades que pide el prompt: un cliente tiene N presupuestos; un presupuesto, como mucho un pedido (`presupuesto_id` único); un pedido, N facturas (por ejemplo anticipo y resto); una factura, N cobros; una rectificativa o un abono apuntan a una sola factura original (`factura_origen_id`).

### 6.3 Ventas

```mermaid
erDiagram
  TIPOS_IMPUESTO {
    uuid id PK
    text nombre "IVA 21 %"
    numeric porcentaje "21.00"
    bool exento
    text causa_exencion "obligatoria si exento"
    bool por_defecto
    bool activo
  }
  PRODUCTOS {
    uuid id PK
    text codigo UK "SRV-001"
    text nombre UK
    text descripcion
    enum tipo "servicio, producto, suscripcion"
    text unidad "hora, unidad, mes"
    numeric precio "sin impuestos, 2 decimales"
    uuid tipo_impuesto_id FK
    enum periodicidad "solo suscripcion: mensual, trimestral, anual"
    bool activo
  }
  PRESUPUESTOS {
    uuid id PK
    text numero UK "P2026-00042, lo pone la BD"
    uuid empresa_id FK "obligatorio"
    uuid contacto_id FK
    uuid oportunidad_id FK
    uuid comercial_id FK "perfiles"
    enum estado "borrador, enviado, aceptado, rechazado, cancelado"
    date fecha_emision
    date valido_hasta "pasada la fecha se muestra Caducado"
    text condiciones
    text notas_internas
    numeric base_imponible "trigger"
    numeric cuota_impuestos "trigger"
    numeric total "trigger"
    uuid token_publico UK "enlace de aceptacion"
    text motivo_rechazo
    timestamptz enviado_en
  }
  PRESUPUESTO_LINEAS {
    uuid id PK
    uuid presupuesto_id FK
    int orden
    uuid producto_id FK "opcional"
    text descripcion
    numeric cantidad "3 decimales"
    numeric precio_unitario
    numeric descuento_pct "0 a 100"
    uuid tipo_impuesto_id FK
    numeric porcentaje_impuesto "copia al guardar"
    numeric base "columna generada"
    numeric cuota "columna generada"
  }
  ACEPTACIONES {
    uuid id PK
    uuid presupuesto_id FK,UK
    text firmante_nombre
    text firmante_nif "opcional"
    text firma_svg "trazo, max 100 KB"
    text huella_documento "SHA-256 de lo aceptado"
    text ip "informativo"
    text user_agent
    timestamptz aceptado_en
  }
  PEDIDOS_VENTA {
    uuid id PK
    text numero UK "PV2026-00017"
    uuid presupuesto_id FK,UK "1 a 1"
    uuid empresa_id FK
    uuid comercial_id FK
    enum estado "confirmado, en_curso, completado, cancelado"
    date fecha
    numeric total "copia del presupuesto"
    numeric importe_facturado "lo mantiene la BD"
    text notas
  }
  TIPOS_IMPUESTO ||--o{ PRODUCTOS : "grava"
  TIPOS_IMPUESTO ||--o{ PRESUPUESTO_LINEAS : "grava"
  PRODUCTOS ||--o{ PRESUPUESTO_LINEAS : "se usa en"
  PRESUPUESTOS ||--|{ PRESUPUESTO_LINEAS : "contiene"
  PRESUPUESTOS ||--o| ACEPTACIONES : "se firma en"
  PRESUPUESTOS ||--o| PEDIDOS_VENTA : "se convierte en"
```

Además, todas las tablas llevan `fecha_creacion` y, cuando se pueden editar, `fecha_actualizacion` con el trigger `set_fecha_actualizacion` que ya existe.

### 6.4 Facturación y finanzas

```mermaid
erDiagram
  DATOS_EMISOR {
    int id PK "siempre 1"
    text razon_social
    text nif
    text direccion
    text codigo_postal
    text ciudad
    text provincia
    text pais
    text email
    text telefono
    text iban "solo se imprime"
    text pie_factura "registro mercantil, LOPD"
  }
  SERIES_FACTURA {
    uuid id PK
    text codigo "F o R"
    enum tipo "ordinaria, rectificativa"
    int anio
    int ultimo_numero "contador con bloqueo"
    bool activa
  }
  FACTURAS {
    uuid id PK
    uuid serie_id FK
    int numero "null en borrador"
    text codigo UK "F2026-0001"
    enum tipo "ordinaria, rectificativa, abono"
    enum estado "borrador, emitida"
    uuid empresa_id FK
    uuid pedido_id FK
    uuid suscripcion_id FK
    uuid factura_origen_id FK "obligatorio en rectificativa y abono"
    text motivo_rectificacion
    date fecha_expedicion
    date fecha_operacion
    date fecha_vencimiento
    jsonb receptor "copia fiscal al emitir"
    jsonb emisor "copia de datos_emisor al emitir"
    numeric base_imponible
    numeric cuota_impuestos
    numeric total
    numeric importe_cobrado "suma de cobros"
    enum forma_pago "transferencia, efectivo, tarjeta, domiciliacion"
    text huella "SHA-256 encadenado"
    text huella_anterior
    timestamptz registrada_en
    uuid emitida_por FK
  }
  FACTURA_LINEAS {
    uuid id PK
    uuid factura_id FK
    int orden
    uuid producto_id FK
    text descripcion
    numeric cantidad
    numeric precio_unitario
    numeric descuento_pct
    numeric porcentaje_impuesto
    numeric base "generada"
    numeric cuota "generada"
  }
  SUSCRIPCIONES {
    uuid id PK
    uuid empresa_id FK
    uuid contacto_id FK
    uuid producto_id FK
    uuid pedido_id FK "opcional"
    text descripcion
    numeric cantidad
    numeric precio
    uuid tipo_impuesto_id FK
    enum periodicidad "mensual, trimestral, anual"
    date fecha_inicio
    date proxima_facturacion
    date fecha_fin
    enum estado "activa, pausada, cancelada"
  }
  CONSUMOS {
    uuid id PK
    uuid suscripcion_id FK
    date fecha
    text concepto
    numeric cantidad
    numeric precio_unitario
    uuid factura_id FK "null hasta facturar"
    uuid registrado_por FK
  }
  COBROS {
    uuid id PK
    uuid factura_id FK
    date fecha
    numeric importe "distinto de 0, negativo es devolucion"
    enum metodo "transferencia, efectivo, tarjeta, domiciliacion"
    text referencia
    uuid movimiento_banco_id FK
    uuid registrado_por FK
    text notas
  }
  MOVIMIENTOS_BANCO {
    uuid id PK
    date fecha
    text concepto
    numeric importe "positivo entra, negativo sale"
    text referencia
    text lote "CSV importado"
    text huella_fila UK "evita importar dos veces"
    enum estado "pendiente, conciliado, ignorado"
    uuid importado_por FK
  }
  RECORDATORIOS_COBRO {
    uuid id PK
    uuid factura_id FK
    int nivel "1 a 3"
    date programado_para
    text asunto
    text cuerpo
    enum estado "pendiente, preparado, marcado_enviado, cancelado"
    enum origen "regla, agente, manual"
    uuid preparado_por FK
    timestamptz marcado_enviado_en
  }
  PROVEEDORES {
    uuid id PK
    text nombre
    text nif UK
    text email
    text telefono
    text direccion
    text categoria_gasto
    bool activo
  }
  FACTURAS_RECIBIDAS {
    uuid id PK
    uuid proveedor_id FK
    text numero_proveedor "UK con proveedor"
    date fecha_expedicion
    date fecha_vencimiento
    text concepto
    numeric base_imponible
    numeric cuota_iva
    numeric retencion
    numeric total
    text categoria_gasto
    enum estado "pendiente_revision, pendiente_pago, pagada"
    date fecha_pago
    uuid movimiento_banco_id FK
    text archivo_path "bucket privado"
    enum origen "manual, ocr"
    jsonb datos_ocr "lectura original de la IA"
    uuid revisada_por FK
  }
  SERIES_FACTURA ||--o{ FACTURAS : "numera"
  FACTURAS ||--|{ FACTURA_LINEAS : "contiene"
  FACTURAS |o--o{ FACTURAS : "rectifica o abona"
  FACTURAS ||--o{ COBROS : "se cobra con"
  FACTURAS ||--o{ RECORDATORIOS_COBRO : "se reclama con"
  SUSCRIPCIONES ||--o{ CONSUMOS : "acumula"
  SUSCRIPCIONES |o--o{ FACTURAS : "se factura en"
  FACTURAS |o--o{ CONSUMOS : "incluye"
  MOVIMIENTOS_BANCO |o--o{ COBROS : "concilia"
  PROVEEDORES ||--o{ FACTURAS_RECIBIDAS : "emite"
  MOVIMIENTOS_BANCO |o--o{ FACTURAS_RECIBIDAS : "paga"
```

**Estados que no se guardan, se calculan** en una vista (`vista_facturas_estado`):
- **Factura:** *pendiente*, *cobro parcial*, *cobrada*, *vencida* (pasado `fecha_vencimiento` y aún con importe pendiente) y *anulada* (tiene un abono por el total).
- **Presupuesto:** *caducado* (enviado y con `valido_hasta` pasado).

Así no hace falta ninguna tarea programada que vaya cambiando estados y el dato nunca se queda desfasado.

### 6.5 Asistente IA

```mermaid
erDiagram
  AGENTE_CONVERSACIONES {
    uuid id PK
    uuid usuario_id FK "null en el bot web"
    enum canal "copiloto, bot_web, ocr, correo"
    text visitante "id anonimo del bot web"
    text titulo
    timestamptz fecha_inicio
    timestamptz fecha_ultimo_mensaje
  }
  AGENTE_MENSAJES {
    uuid id PK
    uuid conversacion_id FK
    enum rol "user, assistant, tool"
    text contenido
    jsonb herramientas "tool_calls pedidas"
    timestamptz fecha
  }
  AGENTE_REGISTROS {
    uuid id PK
    uuid conversacion_id FK
    uuid usuario_id FK
    enum tipo "llm, lectura, escritura"
    text herramienta
    jsonb argumentos
    enum estado "ejecutada, propuesta, confirmada, rechazada, error"
    uuid registro_origen_id FK "la confirmacion apunta a su propuesta"
    jsonb resultado "resumen"
    text modelo
    int tokens_entrada
    int tokens_salida
    int duracion_ms
    text error
    timestamptz fecha
  }
  CORREOS_ENTRANTES {
    uuid id PK
    text remitente
    text asunto
    text cuerpo
    timestamptz recibido_en
    enum origen "pegado, eml"
    enum clasificacion "lead, cliente, proveedor, cobro, spam, otro"
    jsonb analisis "intencion, urgencia, resumen"
    uuid contacto_id FK
    uuid oportunidad_id FK
    uuid factura_recibida_id FK
    enum estado "pendiente, procesado, descartado"
    uuid procesado_por FK
  }
  PUNTUACIONES_LEAD {
    uuid id PK
    uuid oportunidad_id FK
    int puntuacion "0 a 100"
    text motivo
    jsonb factores
    enum metodo "reglas, ia"
    text modelo
    uuid calculada_por FK
    timestamptz fecha
  }
  AGENTE_CONVERSACIONES ||--o{ AGENTE_MENSAJES : "contiene"
  AGENTE_CONVERSACIONES ||--o{ AGENTE_REGISTROS : "deja"
  AGENTE_REGISTROS |o--o{ AGENTE_REGISTROS : "confirma"
```

- `agente_registros` **solo admite inserciones**: no se pueden modificar ni borrar filas, igual que los historiales de RRHH. Una escritura del agente deja tres filas:
  1. `propuesta`
  2. `confirmada`, que solo crea el propio usuario desde un botón mediante la RPC `confirmar_propuesta`
  3. `ejecutada` o `error`
- La ruta de ejecución rechaza cualquier propuesta que no tenga su confirmación del mismo usuario o que ya se haya ejecutado.
- `correos_entrantes`: como no se conecta ningún buzón, el correo se pega o se sube como `.eml`.

### 6.6 Reglas que decide la base de datos

1. **Totales:** un trigger en las líneas recalcula `base`, `cuota` y `total` de la cabecera con `numeric` y `round(…, 2)` por línea.
2. **Edición:** un presupuesto solo se edita en *borrador* (sus líneas igual). Las facturas emitidas no se pueden modificar ni borrar; solo cambia `importe_cobrado`, y lo cambia el trigger de cobros.
3. **Numeración de facturas:** la función `emitir_factura(id)` hace `update series_factura … returning` sobre la fila de la serie, que queda bloqueada hasta terminar.
   - Dos emisiones a la vez reciben números consecutivos y distintos, sin huecos.
   - Presupuestos y pedidos usan una secuencia normal: ahí un hueco no tiene consecuencias legales.
4. **Cadena de huellas:** dentro de esa misma transacción, `huella = SHA-256(NIF emisor | código | fecha | tipo | cuota | total | huella_anterior | registrada_en)`, con `pgcrypto`.
   - Hay una sola cadena para todo el emisor, como en Veri\*factu.
   - `comprobar_cadena()` recalcula todas las huellas y devuelve el primer eslabón roto.
   - Para la prueba de aceptación, tocar el `total` de una factura emitida desde el SQL Editor (desactivando antes el trigger de protección) hace que «Comprobar cadena» marque esa factura.
5. **Rectificativas y abonos:** `crear_rectificativa(id, modo, motivo)` crea un borrador en la serie R a partir de la factura original. En modo *abono* copia las líneas en negativo.
6. **Aceptación pública:**
   - `aceptar_presupuesto(token, nombre, nif, firma)` comprueba en una sola transacción que el presupuesto está enviado y no ha caducado.
   - Guarda la aceptación con la huella del documento, pone el presupuesto en *aceptado* y **crea el pedido automáticamente**.
   - Hay una función parecida para rechazar.
7. **Cobros:** un trigger mantiene `importe_cobrado` e impide cobrar más que el total.
8. **Suscripciones:** `facturar_suscripciones(hasta)` crea **borradores** con los periodos vencidos y los consumos aún sin facturar, y adelanta `proxima_facturacion`.
9. **Conciliación:** una vista sugiere parejas «movimiento ↔ factura» por importe exacto y por el código de la factura en el concepto. La persona confirma.
10. **Informes** (vistas): ventas por mes y por comercial; embudo presupuesto → pedido → factura; antigüedad de la deuda; IVA repercutido y soportado por trimestre, como referencia orientativa para el modelo 303 y con el aviso de que no es una presentación.

### 6.7 Rutas públicas sin la clave de servicio

- `/presupuesto/[token]` usa el cliente **anónimo**. Las RPC `security definer` (`presupuesto_publico`, `aceptar_presupuesto`, `rechazar_presupuesto`) tienen permiso de ejecución para `anon` y solo devuelven ese presupuesto.
- La firma se guarda como texto SVG en `aceptaciones`. No hace falta Storage, así que tampoco la clave de servicio.
- El bot web también va con el cliente anónimo:
  - Puede consultar el catálogo público (`catalogo_publico()`).
  - Puede crear un lead con **el mismo contrato que el formulario de la landing**.
  - Registra cada llamada con una RPC que limita el número de mensajes por visitante y por hora.

### 6.8 Datos de ejemplo (fase 2)

- 4 tipos de impuesto: IVA 21, 10 y 4, y exento.
- Series F2026 y R2026.
- `datos_emisor` copiado de `datos-empresa.json`.
- 3 proveedores.
- Unos 6 presupuestos en distintos estados, 2 pedidos, 5 facturas (una vencida y una con rectificativa), 2 suscripciones con consumos, 10 movimientos de banco y 3 facturas recibidas.

Todo con datos ficticios.

## 7. Decisiones que necesito

Puedes contestar «todo lo recomendado» o indicar solo las que cambian.

| # | Decisión | Recomendado | Alternativa |
|---|---|---|---|
| DV1 | Catálogo | **A:** ampliar `servicios` (en pantalla, «Productos»). `oportunidad_servicios` sigue funcionando y solo hay un catálogo. | B: tabla `productos` nueva y migración de datos |
| DV2 | Actividades | Reutilizar `tareas` + `interacciones` con las FK nuevas | Tabla `actividades` nueva |
| DV3 | Roles | Añadir `administracion` y `rrhh` con la matriz del punto 5 | La matriz de tu prompt, si es otra |
| DV4 | Origen del pedido | Siempre sale de un presupuesto aceptado (dentro o desde el enlace público) | Permitir pedidos sueltos |
| DV5 | Al aceptarse un presupuesto | Su oportunidad pasa sola a *Cerrado / Ganado* | No tocar la oportunidad |
| DV6 | Abono | Rectificativa por el total en negativo que deja la original como *anulada* | Tratar «abono» como devolución de dinero (cobro negativo) |
| DV7 | Suscripciones | Un botón «Generar facturas del periodo» crea borradores y una persona los emite | Emisión automática con un cron de Vercel |
| DV8 | Recordatorios de cobro | Simulados: se prepara el texto, se copia y se marca como enviado | Reutilizar Resend (el prompt deja fuera el correo de terceros) |
| DV9 | Firma de aceptación | SVG guardado en la tabla mediante RPC, sin clave de servicio | Imagen en Storage subida con la clave de servidor |
| DV10 | QR de la factura | Lleva los datos de la factura y el texto «SIMULACIÓN», sin ninguna URL de la AEAT | QR con el formato real de cotejo de la AEAT |
| DV11 | Agente | `@langchain/openai` + `zod` + bucle propio de 5 iteraciones | `fetch` directo a OpenRouter, sin LangChain |
| DV12 | Bot externo | Página `/asistente` en el CRM sin enlace desde la landing (respeta la norma del profesor) | Widget en la landing que llama a la API del CRM (es una conexión, aunque no un enlace; conviene preguntar al profesor) |
| DV13 | Colores de estado | Solo tokens, con la tabla del punto 2 | Seguir usando `amber-*` de Tailwind como en el pipeline |
| DV14 | Linter | ESLint 9 con configuración plana y `npm run lint`, al principio de la fase 2 | — |
| DV15 | Formato de números | F2026-0001, R2026-0001, P2026-00042, PV2026-00017 | El que prefieras |
| DV16 | RRHH pendiente (A6, B, C) | Pausarlo hasta terminar la fase 6 | Intercalarlo |

## 8. Líneas para el diario de decisiones (si se aprueba)

- 28/10/2026 · Los clientes son `empresas` + `contactos`: no se duplica la entidad cliente.
- 28/10/2026 · Los estados derivados (vencida, caducado, cobrada) se calculan en vistas y no se guardan: no hay tareas programadas y no se desfasan.
- 28/10/2026 · La numeración de facturas usa un contador con bloqueo de fila: sin huecos y con números distintos aunque se emita a la vez.
- 28/10/2026 · Una sola cadena de huellas SHA-256 en la BD: cualquier cambio manual se detecta con «Comprobar cadena».
- 28/10/2026 · Las facturas guardan una copia de emisor y receptor: cambiar la ficha del cliente no altera facturas ya emitidas.
- 28/10/2026 · La aceptación pública va por RPC con el cliente anónimo: no se usa la clave de servicio fuera de crear cuentas.
- 28/10/2026 · El agente usa la sesión del usuario y su registro solo admite inserciones: hereda los permisos y deja rastro de todo.
- 28/10/2026 · Las escrituras del agente siguen el flujo propuesta → confirmación del usuario → ejecución: ninguna se ejecuta sin un clic.
