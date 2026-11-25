import type { SVGProps } from 'react';

/**
 * Iconos de la navegación, como SVG en línea.
 *
 * Van dibujados a mano en vez de usar una librería de iconos por dos razones:
 * no añaden ninguna dependencia ni petición de red, y heredan el color del
 * texto con `currentColor`, así cambian solos al marcarse la sección activa.
 */

const base: SVGProps<SVGSVGElement> = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

export function IconoResumen(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  );
}

export function IconoPipeline(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="9.5" y="4" width="5" height="11" rx="1.5" />
      <rect x="16" y="4" width="5" height="7" rx="1.5" />
    </svg>
  );
}

export function IconoContactos(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 5.5a3.2 3.2 0 0 1 0 6" />
      <path d="M18 14.2a5.6 5.6 0 0 1 3.5 5.2" />
    </svg>
  );
}

export function IconoEmpresas(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3 21h18" />
      <path d="M5 21V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5V21" />
      <path d="M14 10h3.5A1.5 1.5 0 0 1 19 11.5V21" />
      <path d="M8 8h3M8 12h3M8 16h3" />
    </svg>
  );
}

export function IconoAgenda(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="m9 15 2 2 4-4" />
    </svg>
  );
}

export function IconoInformes(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3 3v18h18" />
      <path d="M7 15v3M11.5 11v7M16 13v5M20.5 7v11" />
    </svg>
  );
}

export function IconoAutomatizaciones(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M13 2 4.5 13H11l-1 9 8.5-11H12l1-9Z" />
    </svg>
  );
}

export function IconoCatalogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0l-7.3-7.3A2 2 0 0 1 2.7 12V4.7a2 2 0 0 1 2-2H12a2 2 0 0 1 1.4.6l7.2 7.3a2 2 0 0 1 0 2.8Z" />
      <circle cx="7.5" cy="7.5" r="1.5" />
    </svg>
  );
}

// ------------------------------------------------------------------ RRHH
export function IconoEquipo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="9" cy="10.5" r="2.25" />
      <path d="M5.75 16.5a3.5 3.5 0 0 1 6.5 0" />
      <path d="M14.5 9.5h3.5M14.5 13h3.5" />
    </svg>
  );
}

export function IconoReloj(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function IconoSeleccion(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M19 8v6M16 11h6" />
    </svg>
  );
}

export function IconoEstrella(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z" />
    </svg>
  );
}

export function IconoNomina(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5" />
      <path d="M8.5 17c1-1.5 1.8-1.5 2.4-.4.5.9 1.2.9 2-.1.6-.7 1.3-.8 2.6.5" />
    </svg>
  );
}

export function IconoInicio(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19Z" />
      <path d="M9.5 20.5v-6h5v6" />
    </svg>
  );
}

/** Tareas del primer día: portapapeles con una marca. */
export function IconoPrimerDia(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1" />
      <path d="m9 12.5 2 2 4-4" />
    </svg>
  );
}

// --------------------------------------------------------------- MÓDULOS
// Iconos del selector de módulo (arriba a la derecha). Algo más grandes y
// "redondos" que los de la barra lateral para que se lean bien sin texto.

/** Oportunidades: diana con flecha (objetivos de venta). */
export function IconoModuloOportunidades(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M20.6 10.4A9 9 0 1 1 13.6 3.4" />
      <path d="M16.3 11.2a4.5 4.5 0 1 1-3.5-3.5" />
      <path d="M12 12 20 4" />
      <path d="M16.5 4H20v3.5" />
    </svg>
  );
}

/** RRHH: dos personas (equipo). */
export function IconoModuloRrhh(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <circle cx="9" cy="8" r="3.25" />
      <path d="M3 19.5a6 6 0 0 1 12 0" />
      <path d="M15.5 4.9a3.25 3.25 0 0 1 0 6.2" />
      <path d="M17.5 14.2a6 6 0 0 1 3.5 5.3" />
    </svg>
  );
}

/** Ventas: documento con una marca de aceptado (presupuesto → pedido). */
export function IconoModuloVentas(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M14 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V9Z" />
      <path d="M14 3.5V9h5.5" />
      <path d="m8.5 14.5 2.2 2.2 4.8-4.8" />
    </svg>
  );
}

// --------------------------------------------------------------- VENTAS
/** Presupuesto: hoja con líneas y total. */
export function IconoPresupuesto(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v14a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5Z" />
      <path d="M8.5 8h7M8.5 11.5h7M8.5 15h3.5" />
      <path d="M14.5 15h1.5" />
    </svg>
  );
}

/** Pedido: caja con marca. */
export function IconoPedido(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16Z" />
      <path d="M3.5 8 12 12.5 20.5 8M12 12.5v8" />
    </svg>
  );
}

// --------------------------------------------------------------- FACTURACIÓN
/** Registro de facturas: eslabones de una cadena. */
export function IconoCadena(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
    </svg>
  );
}

/** Ajustes: control deslizante. */
export function IconoAjustes(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </svg>
  );
}

/** Cobros: billete con euro. */
export function IconoCobro(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M14.5 9.5a3 3 0 1 0 0 5M9 11.2h4M9 12.8h4" />
    </svg>
  );
}

/** Banco: edificio con columnas. */
export function IconoBanco(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3 9.5 12 4l9 5.5M4 20h16M5 10v8M9.5 10v8M14.5 10v8M19 10v8" />
    </svg>
  );
}

/** Suscripciones: flechas en círculo. */
export function IconoSuscripcion(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" />
    </svg>
  );
}

/** Gastos: recibo con un menos. */
export function IconoGasto(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 11h6" />
    </svg>
  );
}

/** Proveedores: furgoneta. */
export function IconoProveedor(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.5v3h-7" />
      <circle cx="6.5" cy="17.5" r="1.8" />
      <circle cx="17" cy="17.5" r="1.8" />
    </svg>
  );
}

/** Asistente IA: bocadillo con un destello. */
export function IconoModuloAsistente(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M20 12.5a7.5 7.5 0 0 1-11.2 6.5L4 20l1.1-4.2A7.5 7.5 0 1 1 20 12.5Z" />
      <path d="M12.5 8.5v4M10.5 10.5h4" />
    </svg>
  );
}

/** Registro del agente: lista con marcas. */
export function IconoRegistro(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2" />
    </svg>
  );
}

// Listos para los próximos módulos. Basta con añadirlos a MODULOS en
// SelectorModulo.tsx cuando exista su ruta.

/** Facturación: ticket con euro. */
export function IconoModuloFacturacion(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M5 3.5h14v17l-2.33-1.5-2.34 1.5L12 19l-2.33 1.5L7.33 19 5 20.5Z" />
      <path d="M14.5 8.6a3 3 0 1 0 0 4.8" />
      <path d="M8.5 10h4M8.5 12h4" />
    </svg>
  );
}

/** Proyectos: carpeta con tablero. */
export function IconoModuloProyectos(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5Z" />
      <path d="M8 11.5v4.5M12 11.5v2.5M16 11.5v3.5" />
    </svg>
  );
}

/** Soporte: auriculares con micro. */
export function IconoModuloSoporte(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <rect x="3" y="13" width="4" height="6" rx="1.5" />
      <rect x="17" y="13" width="4" height="6" rx="1.5" />
      <path d="M19 19c0 1.4-1.6 2-4 2h-2" />
    </svg>
  );
}

/** Inventario: caja. */
export function IconoModuloInventario(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M12 3 20.5 7.5v9L12 21l-8.5-4.5v-9Z" />
      <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
      <path d="m7.75 5.25 8.5 4.5" />
    </svg>
  );
}

/** Marketing: megáfono. */
export function IconoModuloMarketing(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M4 10v4a1.5 1.5 0 0 0 1.5 1.5H7l9 4.5v-16L7 8.5H5.5A1.5 1.5 0 0 0 4 10Z" />
      <path d="M7 15.5 8.5 21h2.5l-1-5" />
      <path d="M19 9.5a3.5 3.5 0 0 1 0 5" />
    </svg>
  );
}

/** Web: ventana del navegador con un globo. */
export function IconoModuloWeb(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 8.5h18" />
      <path d="M6 6.25h.01M8.5 6.25h.01" />
      <circle cx="12" cy="14.25" r="3.75" />
      <path d="M8.25 14.25h7.5M12 10.5c1.1 1 1.6 2.3 1.6 3.75S13.1 17 12 18c-1.1-1-1.6-2.3-1.6-3.75S10.9 11.5 12 10.5Z" />
    </svg>
  );
}
