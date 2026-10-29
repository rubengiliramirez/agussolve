# Fase 6 · Informes y exportaciones

29/10/2026 · Informes de ventas para todo el equipo comercial; informes financieros y exportaciones a Excel solo para administración.

Hay una **migración nueva, la 019**, que solo crea vistas de lectura. No hay dependencias nuevas: la exportación es CSV para Excel y no hace falta `exceljs`.

## Archivos

| Archivo | Qué es |
|---|---|
| `supabase/migrations/20261029100000_informes.sql` (019) | Cuatro vistas con `security_invoker`, para que cada rol vea solo lo que ya puede leer:<br>· `vista_informe_facturas`: facturas emitidas con mes, trimestre y comercial;<br>· `vista_informe_embudo`: cada presupuesto con su paso de enviado, aceptado, facturado y cobrado;<br>· `vista_antiguedad_deuda`: lo pendiente, por tramos de días;<br>· `vista_iva_trimestral`: IVA repercutido por tipo y soportado.<br>Se retira el permiso a `anon`. |
| `app/(panel)/ventas/informes/page.tsx` | **Ventas → Informes**, con selector de año.<br>· Indicadores: ventas netas, facturas emitidas, factura media y % de presupuestos aceptados.<br>· Gráficos: ventas por mes, embudo del presupuesto al cobro, ventas por comercial y los 8 mejores clientes.<br>· Tabla de presupuestos por comercial.<br>Lo ven admin, comercial y administración. |
| `app/(panel)/facturacion/informes/page.tsx` | **Facturación → Informes y exportar**, con selector de año.<br>· Indicadores: ventas, gastos, ventas menos gastos y pendiente de cobro.<br>· Gráficos: ventas y gastos por mes, y gastos por categoría.<br>· Antigüedad de la deuda, por tramo y por cliente.<br>· IVA por trimestre, con aviso de que es orientativo para el 303.<br>· Formulario de exportación.<br>Solo admin y administración. |
| `app/api/exportar/route.ts` | Descarga en CSV de facturas emitidas, facturas de proveedores, cobros, movimientos del banco o deuda pendiente, para el periodo elegido. Responde 403 a quien no es de administración. |
| `lib/informes.ts` | Funciones puras (y la marca BOM en bytes, `BOM_UTF8`):<br>· meses del año;<br>· agrupar por comercial, cliente o categoría;<br>· tasas;<br>· resumen de IVA de un trimestre;<br>· CSV con «;», coma decimal y BOM, protegido contra fórmulas incrustadas. |
| `components/graficos-informes.tsx` | Gráfico nuevo `IngresosGastos` (barras agrupadas) y su leyenda, con la paleta de gráficos que ya existía. |
| `components/graficos-crm.tsx` | `RankingHorizontal` deja más margen cuando los valores son euros, para que la cifra no se corte. |
| `Sidebar.tsx`, `types/database.ts` | Enlace «Informes» en Ventas y «Informes y exportar» en Facturación (solo admin y administración). Tipos de las vistas nuevas. |

## Cómo aplicarlo

1. **Supabase → SQL Editor**: pega `supabase/migrations/20261029100000_informes.sql` y pulsa **Run**. Al final sale una tabla con cuántas filas tiene cada vista.
2. En `crm/`: `npm run lint` y `npm run build`.
3. Desde la raíz: `git add .`, `git commit -m "Fase 6: informes y exportaciones"` y `git push`.

## Pruebas (las hace Claude en Vercel con Chrome)

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Ventas → Informes. | Cuatro indicadores y cuatro gráficos con los datos del año, y la tabla por comercial. |
| 2 | Comprobar las cifras con Facturas. | «Ventas netas» es la suma de las bases emitidas en el año, con los abonos restados. |
| 3 | Facturación → Informes y exportar. | Ventas y gastos por mes, gastos por categoría, deuda por tramos, IVA de los 4 trimestres con el aviso, y el formulario de exportar. |
| 4 | IVA del 4T. | Coincide con la suma del IVA de las facturas emitidas en octubre, noviembre y diciembre. |
| 5 | «Descargar CSV» de cada tipo, y abrirlo en Excel. | Se descarga `agussolve-<tipo>-<desde>_<hasta>.csv`. En Excel salen las columnas separadas, los acentos bien y los importes con coma. |
| 6 | Fechas al revés en la exportación. | «Revisa las fechas: «desde» tiene que ser anterior a «hasta».» |
| 7 | Con un comercial. | Ve Ventas → Informes. En Facturación no tiene «Informes y exportar», al abrir la página sale «Solo Administración…» y la exportación responde 403. |

En local se probó todo con Postgres, PostgREST y un navegador automático, con administración y comercial: las 5 exportaciones, las fechas al revés, el formulario y los permisos del comercial. También se probaron las funciones de `lib/informes.ts` con casos sueltos: CSV con «;» y comillas, intento de meter una fórmula, meses, IVA y tasas.

## Resultado de las pruebas en Vercel (29/10/2026)

Claude las hizo en `agussolve-crm.vercel.app` con Chrome y la cuenta de admin.

- **1 y 2, correctas:**
  - ventas netas, 28.200,00 € (las 5 facturas con los 2 abonos restados);
  - factura media, 7.600,00 €;
  - en el embudo, facturado 34.122,00 € y cobrado 29.221,50 €.
- **3, correcta:**
  - gastos, 2.100,00 € (la factura «por revisar» no cuenta);
  - deuda, 4.900,50 € de F2026-0004, aún sin vencer.
- **4, correcta:**
  - 4T: base de ventas 15.400,00 €, IVA repercutido 3.234,00 €, base de gastos 1.500,00 €, IVA soportado 315,00 € y retención 45,00 €;
  - diferencia: 2.919,00 € a ingresar.
- **5:** las cinco exportaciones responden 200 con `text/csv`, el número de filas correcto (7, 4, 3, 15 y 1) y los importes con coma («14520,00»).
  - **Fallo encontrado y arreglado:** en Vercel el archivo llegaba sin la marca BOM, y sin ella Excel puede leer mal los acentos.
  - Ahora la ruta añade esa marca como bytes (EF BB BF) delante del texto; en local ya sale bien.
  - Queda abrir un CSV en Excel cuando esté desplegado.
- **6, correcta:** con las fechas al revés responde 400 y explica el error.
- **7, pendiente:** necesita una cuenta comercial. En local sí se probó.

## Defensa (una frase por decisión)

- **Los informes salen de vistas SQL con `security_invoker`.** El cálculo está en un solo sitio y RLS decide quién ve qué; un comercial no ve el IVA soportado ni los gastos aunque llame a la vista.
- **Ventas netas, con los abonos restados.** Si una factura se anula con un abono, no debe contar como venta.
- **Bases sin IVA en ventas y gastos; importes con IVA en el embudo y la deuda.** Lo que la empresa gana se mide sin IVA, y lo que el cliente debe se mide con IVA, que es lo que paga.
- **El IVA trimestral es orientativo y lo dice.** Presentar el 303 está fuera de alcance; el informe ayuda a la gestoría, no la sustituye.
- **Exportación en CSV y no en .xlsx.** Excel en español lo abre directamente si lleva «;», coma decimal y BOM, y así no se añade una dependencia pesada.
- **Las celdas que empiezan por «=», «+», «-» o «@» se escapan.** Evita que un concepto del banco se ejecute como fórmula al abrir el archivo (inyección CSV).
- **La antigüedad de la deuda es una foto de hoy, en tramos de 30 días.** Es como la leen los departamentos de cobros.

## Diario de decisiones

- 29/10/2026 · Fase 6: migración 019 con cuatro vistas de informes (`security_invoker`).
- 29/10/2026 · Ventas → Informes para todo el equipo comercial: ventas por mes, embudo, comerciales y clientes.
- 29/10/2026 · Facturación → Informes y exportar, solo para administración: resultado, deuda, IVA orientativo y CSV.
- 29/10/2026 · Exportación en CSV para Excel (sin `exceljs`), protegida contra fórmulas incrustadas.
