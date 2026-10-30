# Optimización del rendimiento del CRM

30/10/2026 · Ninguna funcionalidad cambia: las pantallas, el diseño, las rutas, los flujos, los permisos y los datos siguen igual. La web carga antes y la navegación va más fluida.

## 1. Lo más importante: la región de Vercel

| | Región |
|---|---|
| Supabase (Project Settings → General) | **West EU (Irlanda), eu-west-1** |
| Funciones de Vercel (cabecera `x-vercel-id` de cada página) | **iad1, Washington (EE. UU.)** |

Cada página llama 3 o 4 veces seguidas a Supabase, y cada llamada cruza el Atlántico (unos 80 ms de ida y vuelta).

El layout del panel ya pedía `preferredRegion = 'fra1'`, pero Vercel lo ignoraba: las respuestas salían de `iad1`.

**Cómo se arregla:**
1. Con `crm/vercel.json`, que ya está en tu carpeta: `{"regions": ["dub1"]}` (Dublín, la región de Vercel junto a la de Supabase). Se aplica en el próximo despliegue.
2. Comprueba también el panel de Vercel: proyecto **agussolve-crm** → **Settings → Functions → Function Region** → **Dublin, Ireland (West) – dub1**. Guarda y vuelve a desplegar.
3. Para verificarlo, en las DevTools del navegador mira la cabecera `x-vercel-id` de la página: debe terminar en `::dub1::…`, no en `::iad1::…`.

En el plan Hobby se puede elegir una sola región, y basta con esta. Con las funciones en Dublín, cada llamada a Supabase pasa de unos 80 ms a 1–3 ms.

## 2. Métricas: antes y después

**Medición en local, siempre con los mismos datos.**
- **JS:** «First Load JS» de `next build`, comprimido. El «después» es el último build (`npm run build` correcto y `npm run lint` sin avisos).
- **Consultas:** peticiones REST a Supabase al cargar la página. Además hay 2 llamadas de autenticación por página, que no cambian: el middleware y el layout.
- **Respuesta:** tiempo del servidor simulando 80 ms por llamada, que es la situación actual iad1 ↔ Irlanda.

Las consultas y los tiempos se midieron con la versión optimizada antes de los dos últimos retoques (los logos y `CamposFactura`), que no cambian ninguna consulta.

| Ruta | JS antes | JS después | Diferencia | Consultas | Respuesta (ms) |
|---|---|---|---|---|---|
| `/` | 232 kB | 232 kB | +0 kB | 7 → 7 | 383 → 325 |
| `/agenda` | 110 kB | 111 kB | +1 kB* | 3 → 3 |  |
| `/asistente` | 109 kB | 109 kB | +0 kB | 2 → 2 | 354 → 355 |
| `/asistente/registro` | 106 kB | 106 kB | +0 kB | 7 → 7 |  |
| `/automatizaciones` | 109 kB | 109 kB | +0 kB | 4 → 4 |  |
| `/contactos` | 108 kB | 109 kB | +1 kB* | 3 → 3 |  |
| `/contactos/[id]` | 108 kB | 109 kB | +1 kB* | 6 → 5 | 457 → 288 |
| `/empresas` | 108 kB | 109 kB | +1 kB* | 4 → 4 |  |
| `/empresas/[id]` | 114 kB | 112 kB | −2 kB | 5 → 5 | 451 → 289 |
| `/facturacion` | 110 kB | 110 kB | +0 kB | 4 → 4 | 374 → 364 |
| `/facturacion/ajustes` | 108 kB | 108 kB | +0 kB | 4 → 4 |  |
| `/facturacion/banco` | 111 kB | 112 kB | +1 kB* | 8 → 8 |  |
| `/facturacion/cadena` | 106 kB | 106 kB | +0 kB | 2 → 2 |  |
| `/facturacion/cobros` | 108 kB | 108 kB | +0 kB | 7 → 7 |  |
| `/facturacion/facturas/[id]` | 120 kB | 117 kB | −3 kB | 7 → 7 | 449 → 376 |
| `/facturacion/gastos` | 154 kB | 117 kB | **−37 kB** | 3 → 3 | 359 → 282 |
| `/facturacion/gastos/[id]` | 156 kB | 119 kB | **−37 kB** | 4 → 3 | 438 → 358 |
| `/facturacion/informes` | 240 kB | 240 kB | +0 kB | 6 → 6 |  |
| `/facturacion/proveedores` | 110 kB | 111 kB | +1 kB* | 3 → 3 |  |
| `/facturacion/suscripciones` | 113 kB | 113 kB | +0 kB | 5 → 5 |  |
| `/facturacion/suscripciones/[id]` | 113 kB | 113 kB | +0 kB | 8 → 6 | 446 → 370 |
| `/informes` | 240 kB | 241 kB | +1 kB* | 5 → 5 |  |
| `/login`, `/recuperar`, `/nueva-contrasena` | 108 kB | 108 kB | +0 kB | — |  |
| `/oportunidades/[id]` | 119 kB | 118 kB | −1 kB | 10 → 10 | 465 → 382 |
| `/perfil` | 110 kB | 110 kB | +0 kB | 2 → 2 | 351 → 350 |
| `/pipeline` | 110 kB | 111 kB | +1 kB* | 3 → 3 | 362 → 303 |
| `/presupuesto/[token]` | 109 kB | 109 kB | +0 kB | — |  |
| `/rrhh` | 281 kB | 244 kB | **−37 kB** | 9 → 9 | 452 → 369 |
| `/rrhh/empleados` | 152 kB | 115 kB | **−37 kB** | 6 → 6 | 443 → 288 |
| `/rrhh/empleados/[id]` | 155 kB | 118 kB | **−37 kB** | 12 → 12 | 558 → 474 |
| `/rrhh/evaluaciones` | 152 kB | 115 kB | **−37 kB** | 4 → 4 |  |
| `/rrhh/horarios` | 149 kB | 112 kB | **−37 kB** | 5 → 5 | 441 → 280 |
| `/rrhh/nominas` | 152 kB | 115 kB | **−37 kB** | 4 → 4 |  |
| `/rrhh/primer-dia` | 152 kB | 115 kB | **−37 kB** | 5 → 5 |  |
| `/rrhh/seleccion` | 152 kB | 115 kB | **−37 kB** | 5 → 5 |  |
| `/ventas` | 111 kB | 111 kB | +0 kB | 7 → 7 | 373 → 376 |
| `/ventas/informes` | 232 kB | 232 kB | +0 kB | 5 → 5 |  |
| `/ventas/pedidos` | 106 kB | 106 kB | +0 kB | 2 → 2 |  |
| `/ventas/pedidos/[id]` | 113 kB | 114 kB | +1 kB* | 4 → 4 | 454 → 446 |
| `/ventas/presupuestos/[id]` | 115 kB | 115 kB | +0 kB | 15 → 11 | 471 → 384 |
| `/ventas/productos` | 110 kB | 110 kB | +0 kB | 3 → 3 |  |

\* Ese +1 kB es redondeo de `next build`: el helper de los logos del menú lateral añade unos 0,1 kB.

**Otras cifras:**
- **Logos.** Los tres PNG pesaban 70 KB y ahora se sirven en WebP a su tamaño real: 27 KB. El logo del login baja de 37 a 14 KB, y el icono y el texto del menú lateral, de 33 a 13 KB.
- **Peticiones a Supabase.** Cada página hace 2 llamadas de autenticación más las consultas de la tabla. Si cuentas también el prefetch de los enlaces del menú lateral, son de 10 a 21 llamadas de autenticación por página: es el precio de que la navegación sea instantánea (se dejó así en la fase 5).

Con 80 ms por llamada, las fichas responden unos 80–170 ms antes. Las mejoras de la tabla se suman a las de la región. Las páginas que no mejoran son las que necesitan el perfil para decidir qué consultas lanzar: «Ventas», «Facturas», «Perfil» y «Asistente».

## 3. Cambios, uno por línea

**Despliegue**
- La región de Vercel pasa a Dublín (`dub1`), junto a Supabase. Archivos: `crm/vercel.json` (nuevo) y `src/app/(panel)/layout.tsx`.

**Datos y Supabase**
- Un solo cliente de Supabase por petición. Las páginas que no necesitan el perfil para decidir qué consultar ya no esperan a `getUser()` + perfil y lanzan sus consultas a la vez que el layout comprueba la sesión. Ahorra un viaje a Supabase por página.
  - `src/lib/sesion.ts`
  - `pipeline`, `contactos`, `contactos/[id]`, `empresas`, `empresas/[id]`, `informes`, `ventas/informes` y `ventas/pedidos`
- El perfil solo se usa para lo que se enseña, así que se resuelve en paralelo con las consultas.
  - `page.tsx` (resumen), `agenda` y `automatizaciones`
  - `facturacion/ajustes`, `facturacion/cobros` y `ventas/productos`
- Las pantallas solo para Administración lanzan sus consultas mientras se comprueba el permiso. RLS ya las limita y, sin permiso, el resultado se descarta y se ve el mismo aviso. Archivos: `facturacion/gastos`, `facturacion/banco` y `facturacion/proveedores`.
- RRHH:
  - La ficha de empleado de quien entra y su perfil se piden a la vez (`src/lib/rrhh.ts`, `sesionRrhh`).
  - Las pantallas de gestión lanzan sus consultas mientras se comprueba el permiso: `rrhh/empleados`, `horarios`, `nominas`, `evaluaciones`, `primer-dia`, `seleccion` y `rrhh/empleados/[id]`.
- Fichas: la fila principal y todo lo que depende solo del id van en una sola tanda (`Promise.all`). Archivos: `oportunidades/[id]`, `empresas/[id]`, `contactos/[id]` y `facturacion/facturas/[id]`.
- Lo que dependía de la fila principal ahora viene embebido en la misma consulta, con las relaciones de PostgREST y el mismo RLS:
  - el proveedor y el movimiento del banco del gasto (`facturacion/gastos/[id]`);
  - la empresa y el producto de la suscripción (`facturacion/suscripciones/[id]`);
  - la empresa con sus contactos y oportunidades, el contacto y la oportunidad del presupuesto (`ventas/presupuestos/[id]`);
  - el pedido de la factura (`facturacion/facturas/[id]`).
- Ficha de contacto: su empresa se toma de la lista completa de empresas, que ya se cargaba. Solo se pide aparte si no está. Archivo: `contactos/[id]`.
- Asistente: la lista de conversaciones y los mensajes de la conversación abierta se piden a la vez. Archivo: `asistente/page.tsx`.
- Lista de gastos: columnas concretas en lugar de `select('*')`, sin `datos_ocr` (el JSON leído por la IA, que la lista no enseña). Archivo: `facturacion/gastos/page.tsx`.

**JavaScript del navegador**
- El cliente de Supabase del navegador (unos 37 kB) se carga solo al subir un archivo, firmar una nómina o leer una factura, en vez de en cada página de RRHH y Gastos. Archivos: `components/SubidaArchivo.tsx`, `components/FirmaNomina.tsx` y `components/facturacion/LectorFactura.tsx`.
- El panel del copiloto se carga con `next/dynamic` al abrirlo. Se descarga antes, al pasar el ratón o el foco por «Preguntar a la IA», así que sale igual de rápido. La conversación se conserva al cerrar y volver a abrir. Archivos: `components/asistente/Copiloto.tsx` y `components/asistente/PanelCopiloto.tsx` (nuevo).
- La tarjeta de acceso (login, recuperar y nueva contraseña) pasa a componente de servidor: no envía JavaScript. Archivos: `components/PantallaAcceso.tsx` (nuevo), `components/FormulariosAcceso.tsx` y los tres `page.tsx`.
- `CamposFactura` pasa a componente de servidor; su buscador sigue siendo de cliente. Archivo: `components/facturacion/CamposFactura.tsx`.

**Recursos estáticos y configuración**
- Los logos del login y del menú lateral pasan por el optimizador de imágenes de Next, a su tamaño real, en WebP y con calidad 90, de 70 a 27 KB. Archivos: `src/lib/imagen.ts` (nuevo), `components/Sidebar.tsx` y `components/PantallaAcceso.tsx`.
  - Se escribe un `<img>` con `srcSet` en lugar de `<Image>` porque `<Image>` añadía 5 kB de JavaScript al login.
  - Se descartó AVIF porque dejaba un halo casi invisible en la transparencia del icono.
  - Comprobado píxel a píxel: no hay diferencias visibles.
- `next.config.mjs`:
  - `images` en WebP con calidades permitidas 75 y 90;
  - `optimizePackageImports: ['recharts']`, que Next ya aplica por defecto (queda explícito).
- Middleware: el matcher deja fuera también AVIF, fuentes y mapas. Las rutas públicas (`/login`, `/recuperar`, `/presupuesto/…`) siguen pasando, porque el middleware redirige a quien ya ha entrado y aplica los permisos por rol. Archivo: `src/middleware.ts`.

**Base de datos (las ejecutas tú)**
- `supabase/migrations/20261030100000_indices_rendimiento.sql`: 27 índices nuevos. Cubren los filtros y órdenes que usan las pantallas y las claves ajenas sin índice.
- `supabase/migrations/20261030110000_rls_select_envuelto_opcional.sql` (**opcional**): envuelve `auth.uid()` y las funciones de permisos en `(select …)` en las 37 políticas de 129 que aún no lo hacían. Es lo que pediste para RLS.
  - La condición de cada política es exactamente la misma.
  - Lo dejo aparte porque toca políticas, no solo índices, y tu norma solo permitía índices: decide tú si lo ejecutas.

## 4. Migración de índices

Archivo: `supabase/migrations/20261030100000_indices_rendimiento.sql`.
- Se puede ejecutar más de una vez (`if not exists`).
- Termina con un `analyze`.
- Probada dos veces seguidas en local, sin errores.

| Módulo | Índices |
|---|---|
| CRM y ventas | tareas por oportunidad, contacto y empresa · interacciones por empresa y fecha · presupuestos y pedidos por comercial · presupuestos por contacto · líneas por producto · registro de automatizaciones por oportunidad y por regla |
| Facturación | facturas por suscripción · consumos ya facturados · suscripciones por pedido · gastos por fecha y por movimiento del banco · cobros por fecha · recordatorios por fecha |
| RRHH | fichajes por entrada · vacaciones por fecha de fin y pendientes · nóminas sin firmar · tareas de acogida pendientes · historial de evaluaciones por empleado · candidato ↔ empleado |
| Agente | registro por fecha |

Para aplicarla: Supabase → **SQL Editor** → pega el archivo → **Run**. Si quieres la de RLS, ejecútala después, también desde el SQL Editor.

## 5. Lo que no he tocado y qué haría falta

| Qué | Por qué no | Qué haría falta |
|---|---|---|
| Gráficos (recharts) con `next/dynamic` | Están en la parte visible al entrar (Resumen, Informes) y hoy se pintan ya en el HTML del servidor. Cargarlos después enseñaría un hueco vacío un momento: un cambio visible. | Solo valdría para gráficos que queden por debajo de la pantalla al entrar. |
| Kanban, chat del Asistente y PDF con `next/dynamic` | El Kanban usa el arrastre nativo del navegador (sin librería) y es lo primero que se ve en Pipeline; el chat es la pantalla del Asistente. Los PDF ya se generan en el servidor y la firma de nóminas ya cargaba pdf-lib al firmar. | Nada: no hay código pesado que aplazar. |
| Suspense por secciones | Ya hay un `loading.tsx` del panel que se enseña al instante al navegar. Partir cada página en bloques con su propio esqueleto cambia lo que se ve mientras carga, y con la región arreglada los datos llegan en milisegundos. | Separar cada página en componentes asíncronos con su `<Suspense>`. Tendría sentido si alguna consulta tardara de verdad. |
| Caché de catálogos (tipos de IVA, series, datos fiscales) con `unstable_cache` | Esas consultas usan la sesión del usuario (cookies), y RLS decide qué ve cada uno. La caché de Next no admite cookies; habría que leer con la clave de servicio, que el CRM no usa por diseño (solo para crear cuentas). | Políticas que dejen leer esos catálogos con la clave anónima, o un cliente de servidor sin sesión solo para ellos. |
| Menos llamadas a Supabase Auth (middleware + layout) | Pasar el usuario del middleware al layout por una cabecera exige firmarla para que nadie la falsifique. Usar `getSession()` en el middleware va contra la recomendación de Supabase. | Actualizar `@supabase/supabase-js` a una versión con `getClaims()` (valida el JWT sin red) y activar las claves JWT asimétricas en Supabase. |
| Prefetch automático del menú lateral | Es lo que hace la navegación instantánea (fase 5). Cuesta 2 llamadas de autenticación por enlace en segundo plano. | Pasarlo a `prefetch` al pasar el ratón, si en el futuro hay muchos usuarios a la vez. |
| `select('*')` en el resto de pantallas | Son tablas estrechas (perfiles, tipos de IVA, fichajes…) y los tipos `Empleado`, `Perfil`… se pasan enteros a los componentes. Cambiarlos obliga a revisar componente a componente, para ganar muy pocos bytes. | Definir tipos parciales por pantalla y ajustar los componentes que los reciben. |
| Paginación o virtualización en más listas | Las listas largas ya están paginadas (pedidos, facturas, presupuestos, banco, empresas). En el resto, añadir paginación cambia lo que se ve. | Añadir paginación en RRHH o en Gastos cuando crezcan los datos. |
| Debounce en buscadores | No hay ningún filtro que vaya al servidor en cada tecla: las búsquedas de las listas se envían con el botón «Buscar», y el buscador de los formularios filtra en memoria (8 resultados). | Nada. |
| `router.refresh()` del Asistente | Es lo que trae del servidor la respuesta guardada y la lista de conversaciones. En el copiloto ya no se recarga la página (fase 8). | Pasar el Asistente a estado local, como el copiloto. |
| `next/image` en las fotos de empleados | Son enlaces firmados de Supabase que cambian en cada visita: el optimizador las procesaría cada vez y gastaría la cuota gratuita de Vercel. | Rutas públicas estables para las fotos, o un `loader` propio con la transformación de imágenes de Supabase (de pago). |
| Código y dependencias sin uso | Knip no encuentra archivos ni dependencias sin uso. `react-is` es necesaria para recharts; `eslint-config-next` la usa `eslint.config.mjs`. Los iconos de módulos futuros no se importan, pero Next ya los quita del paquete. | Nada. |
| Realtime | No hay suscripciones de Realtime en el código, así que no hay nada que cerrar. | Nada. |

## 6. Verificación

- **Build y lint.** `npm run build` correcto y `npm run lint` sin avisos, con el código final.
  - El build se ejecuta en una copia que quita la descarga de Google Fonts, porque el entorno de pruebas no tiene acceso a Google. Es el mismo arreglo de todas las fases; tu código no cambia.
- **Comparación pantalla a pantalla** con la versión anterior, con los mismos datos: 147 pantallas (49 rutas × admin, comercial y administración), comparando texto, controles, enlaces e imágenes.
  - Salieron 144 idénticas.
  - Las 3 diferentes eran gráficos todavía animándose; con más espera de carga son idénticas.
  - Esta comparación se hizo antes de los dos últimos retoques (logos y `CamposFactura`). La repetición con el código final se cortó a petición tuya, así que esos dos retoques no han pasado por ella. Sí han pasado el build, el lint y la comparación de capturas de los logos.
- **Pruebas de todas las fases, en verde:**
  - presupuestos y enlace público;
  - facturas, abono, PDF y cadena;
  - cobros, banco, suscripciones y gastos;
  - informes y CSV;
  - agente, con las pruebas de seguridad de RLS;
  - copiloto y lectura de facturas.
- **Flujos nuevos, iguales en las dos versiones:** arrastrar en el Kanban (crea la tarea automática), nueva oportunidad, fichar entrada y salida, y pedir vacaciones.
- **Políticas RLS opcionales aplicadas en local:** las pruebas de seguridad del agente y de RRHH dan el mismo resultado.
