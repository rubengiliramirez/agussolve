'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useTransition, type ComponentType, type SVGProps } from 'react';

import { cerrarSesion } from '@/app/auth/actions';
import {
  IconoAgenda, IconoAutomatizaciones, IconoCatalogo, IconoContactos, IconoEmpresas,
  IconoEquipo, IconoEstrella, IconoInicio, IconoNomina, IconoPrimerDia, IconoReloj, IconoSeleccion,
  IconoAjustes, IconoCadena, IconoInformes, IconoModuloFacturacion, IconoPedido, IconoPipeline, IconoPresupuesto,
  IconoResumen, IconoCobro, IconoBanco, IconoSuscripcion, IconoGasto, IconoProveedor, IconoModuloAsistente, IconoRegistro, IconoModuloWeb,
} from '@/components/iconos';
import { iniciales } from '@/lib/formato';
import { imagenOptimizada, srcSetOptimizado } from '@/lib/imagen';
import { ETIQUETAS_ROL, moduloDeRuta, puedeAbrirModulo } from '@/lib/roles';
import type { RolUsuario } from '@/types/database';

interface Seccion {
  href: string;
  titulo: string;
  Icono: ComponentType<SVGProps<SVGSVGElement>>;
  /** Si solo la ven algunos roles (lo demás lo vuelve a filtrar RLS). */
  roles?: RolUsuario[];
}

/** Módulo de Oportunidades (todo lo que ya existía). */
const SECCIONES_OPORTUNIDADES: Seccion[] = [
  { href: '/',                 titulo: 'Resumen',          Icono: IconoResumen },
  { href: '/pipeline',         titulo: 'Pipeline',         Icono: IconoPipeline },
  { href: '/contactos',        titulo: 'Contactos',        Icono: IconoContactos },
  { href: '/empresas',         titulo: 'Empresas',         Icono: IconoEmpresas },
  { href: '/agenda',           titulo: 'Agenda',           Icono: IconoAgenda },
  { href: '/informes',         titulo: 'Informes',         Icono: IconoInformes },
  { href: '/automatizaciones', titulo: 'Automatizaciones', Icono: IconoAutomatizaciones },
];

/** Módulo de Ventas: del presupuesto al pedido. El catálogo vive aquí. */
const SECCIONES_VENTAS: Seccion[] = [
  { href: '/ventas',           titulo: 'Presupuestos', Icono: IconoPresupuesto },
  { href: '/ventas/pedidos',   titulo: 'Pedidos',      Icono: IconoPedido },
  { href: '/ventas/productos', titulo: 'Productos',    Icono: IconoCatalogo },
  { href: '/ventas/informes',  titulo: 'Informes',     Icono: IconoInformes },
];

/** Módulo de Facturación y finanzas. */
const ADMINISTRACION: RolUsuario[] = ['admin', 'administracion'];
const SECCIONES_FACTURACION: Seccion[] = [
  { href: '/facturacion',               titulo: 'Facturas',              Icono: IconoModuloFacturacion },
  { href: '/facturacion/cobros',        titulo: 'Cobros y recobro',      Icono: IconoCobro },
  { href: '/facturacion/banco',         titulo: 'Banco',                 Icono: IconoBanco, roles: ADMINISTRACION },
  { href: '/facturacion/suscripciones', titulo: 'Suscripciones',         Icono: IconoSuscripcion },
  { href: '/facturacion/gastos',        titulo: 'Gastos',                Icono: IconoGasto, roles: ADMINISTRACION },
  { href: '/facturacion/proveedores',   titulo: 'Proveedores',           Icono: IconoProveedor, roles: ADMINISTRACION },
  { href: '/facturacion/informes',      titulo: 'Informes y exportar',   Icono: IconoInformes, roles: ADMINISTRACION },
  { href: '/facturacion/cadena',        titulo: 'Registro de facturas',  Icono: IconoCadena },
  { href: '/facturacion/ajustes',       titulo: 'Ajustes',               Icono: IconoAjustes },
];

/** Módulo Web: las webs de los clientes. Mensajes y Plantillas llegan en la fase 6. */
const SECCIONES_WEB: Seccion[] = [
  { href: '/web',            titulo: 'Webs',       Icono: IconoModuloWeb },
  { href: '/web/mensajes',   titulo: 'Mensajes',   Icono: IconoContactos },
  { href: '/web/plantillas', titulo: 'Plantillas', Icono: IconoCatalogo },
];

/** Asistente IA (fase 7): las conversaciones y el registro de todo lo que hace. */
const SECCIONES_ASISTENTE: Seccion[] = [
  { href: '/asistente',          titulo: 'Conversaciones',      Icono: IconoModuloAsistente },
  { href: '/asistente/registro', titulo: 'Registro del agente', Icono: IconoRegistro },
];

/** Módulo de RRHH para quien lo gestiona (admin o rrhh): todo el equipo. */
const SECCIONES_RRHH_ADMIN: Seccion[] = [
  { href: '/rrhh',              titulo: 'Resumen RRHH',  Icono: IconoInicio },
  { href: '/rrhh/empleados',    titulo: 'Empleados',     Icono: IconoEquipo },
  { href: '/rrhh/primer-dia',   titulo: 'Primer día',    Icono: IconoPrimerDia },
  { href: '/rrhh/horarios',     titulo: 'Horarios',      Icono: IconoReloj },
  { href: '/rrhh/seleccion',    titulo: 'Selección',     Icono: IconoSeleccion },
  { href: '/rrhh/evaluaciones', titulo: 'Evaluaciones',  Icono: IconoEstrella },
  { href: '/rrhh/nominas',      titulo: 'Nóminas',       Icono: IconoNomina },
];

/** Módulo de RRHH para el resto: solo su propio espacio. */
const SECCIONES_RRHH_PERSONAL: Seccion[] = [
  { href: '/rrhh', titulo: 'Mi espacio', Icono: IconoInicio },
];

interface Props {
  nombre: string;
  email: string;
  rol: RolUsuario;
}

/**
 * Barra lateral plegable.
 *
 * En reposo mide 4rem y solo muestra los iconos. Al pasar el ratón por
 * encima se despliega a 16rem y aparecen los nombres.
 *
 * Dos detalles de implementación que importan:
 *
 * 1. El panel va en `position: fixed` y se deja un espaciador de 4rem en el
 *    flujo. Así, al desplegarse, se superpone al contenido en vez de
 *    empujarlo: la página no se reorganiza cada vez que pasa el cursor.
 *
 * 2. `focus-within` acompaña a `hover` para que al recorrer el menú con el
 *    tabulador también se abra. Solo con hover, el teclado quedaría fuera.
 *
 * 3. En pantallas táctiles no hay "pasar por encima": el primer toque dejaba
 *    la barra abierta tapando el contenido. `hoverOnlyWhenSupported` (en
 *    tailwind.config.ts) hace que `hover:` solo se aplique con ratón; en
 *    móvil la barra se queda en iconos y cada uno lleva su nombre en `title`.
 */
export function Sidebar({ nombre, email, rol }: Props) {
  // Gestiona RRHH (ve a todo el equipo) el admin y el rol rrhh.
  const gestorRrhh = rol === 'admin' || rol === 'rrhh';
  // Quien no abre Oportunidades (empleado, rrhh) vive en RRHH.
  const soloRrhh = !puedeAbrirModulo(rol, 'oportunidades');
  const ruta = usePathname();
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [destino, setDestino] = useState<string | null>(null);

  // La página de inicio de cada módulo solo se marca si estás justo en ella;
  // «Presupuestos» (/ventas) también cuando abres un presupuesto.
  const activa = (href: string) => {
    if (href === '/' || href === '/rrhh' || href === '/asistente') return ruta === href;
    if (href === '/web') return ruta === '/web' || (ruta.startsWith('/web/') && !ruta.startsWith('/web/mensajes') && !ruta.startsWith('/web/plantillas'));
    if (href === '/ventas') return ruta === '/ventas' || ruta.startsWith('/ventas/presupuestos');
    if (href === '/facturacion') return ruta === '/facturacion' || ruta.startsWith('/facturacion/facturas');
    return ruta === href || ruta.startsWith(`${href}/`);
  };

  // El módulo lo decide la URL (lib/roles.ts).
  // (el empleado y RRHH también tienen el asistente)
  const moduloUrl = moduloDeRuta(ruta);
  const modulo = soloRrhh && moduloUrl !== 'asistente' ? 'rrhh' : moduloUrl;
  const enRrhh = modulo === 'rrhh';
  const SECCIONES = enRrhh
    ? gestorRrhh ? SECCIONES_RRHH_ADMIN : SECCIONES_RRHH_PERSONAL
    : modulo === 'ventas' ? SECCIONES_VENTAS
    : modulo === 'facturacion' ? SECCIONES_FACTURACION
    : modulo === 'web' ? SECCIONES_WEB
    : modulo === 'asistente' ? SECCIONES_ASISTENTE
    : SECCIONES_OPORTUNIDADES;

  function navegar(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();

    // `event.detail` vale 0 cuando el "clic" vino del teclado (Enter sobre el
    // enlace) y >= 1 cuando fue un clic real de ratón. Solo en el segundo
    // caso soltamos el foco: si no, el enlace se queda enfocado, `focus-within`
    // sigue activo y la barra no se pliega al retirar el cursor. Quitarlo
    // siempre dejaría al usuario de teclado sin saber dónde está.
    if (event.detail > 0) event.currentTarget.blur();

    if (activa(href)) return;
    setDestino(href);
    startTransition(() => router.push(href));
  }

  return (
    <>
      {/* Espaciador: reserva el ancho plegado en el flujo del documento */}
      <div className="w-16 shrink-0" aria-hidden />

      <aside
        className="group fixed inset-y-0 left-0 z-40 flex w-16 flex-col overflow-hidden border-r border-surface-container-high bg-surface-container-lowest py-space-lg shadow-tier-1 transition-[width] duration-200 ease-out hover:w-64 hover:shadow-flyout focus-within:w-64 focus-within:shadow-flyout"
        aria-label="Navegación principal"
      >
        {/* Marca */}
        {/* Plegada se ve la nube; al desplegar aparece el nombre al lado. */}
        <Link href={enRrhh ? '/rrhh' : '/'} aria-label="AgusSolve, ir al inicio" className="mb-space-lg flex h-9 shrink-0 items-center gap-2.5 px-3.5">
          {/* Optimizador de Next: a su tamaño real (36 px y 22 px de alto) en WebP, sin <Image> en el cliente */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imagenOptimizada('/marca/icono.png', 96)} srcSet={srcSetOptimizado('/marca/icono.png', 48, 96)}
            alt="" width={36} height={36} fetchPriority="high" className="h-9 w-9 shrink-0" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imagenOptimizada('/marca/palabra.png', 256)}
            srcSet={srcSetOptimizado('/marca/palabra.png', 128, 256)}
            alt=""
            width={107}
            height={22}
            className="h-[22px] w-auto opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
          />
        </Link>

        {/* Navegación */}
        <nav className="flex flex-1 flex-col gap-1 px-2">
          {SECCIONES.filter((x) => !x.roles || x.roles.includes(rol)).map(({ href, titulo, Icono }) => {
            const esActiva = activa(href);
            const cargando = pendiente && destino === href;

            return (
              <Link
                key={href}
                href={href}
                // Prefetch automático: con loading.tsx se precarga solo el esqueleto de
                // cada sección. Con `prefetch` (completo) cada página cargaba los datos
                // de TODAS las secciones del menú, y con 8 secciones eran 8 consultas
                // completas a Supabase en cada visita.
                onClick={(e) => navegar(e, href)}
                title={titulo}
                aria-current={esActiva ? 'page' : undefined}
                className={[
                  'flex h-11 shrink-0 items-center gap-3 rounded-lg px-3 transition-colors',
                  esActiva || cargando
                    ? 'bg-primary-container text-on-primary'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-primary',
                ].join(' ')}
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center">
                  {cargando ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  ) : (
                    <Icono />
                  )}
                </span>
                <span className="whitespace-nowrap font-label-md text-[14px] font-bold opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                  {titulo}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Usuario */}
        <div className="mt-space-md shrink-0 border-t border-surface-container-high px-2 pt-space-md">
          <Link
            href="/perfil"
            onClick={(e) => navegar(e, '/perfil')}
            title="Mi perfil"
            aria-current={activa('/perfil') ? 'page' : undefined}
            className={[
              'flex h-11 items-center gap-3 rounded-lg px-3 transition-colors',
              activa('/perfil') ? 'bg-surface-container-high' : 'hover:bg-surface-container-low',
            ].join(' ')}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-on-secondary">
              {iniciales(nombre)}
            </span>
            <span className="min-w-0 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
              <span className="block truncate font-label-md text-[13px] font-bold text-primary">
                {nombre}
              </span>
              <span className="block truncate font-body-sm text-[11px] text-on-surface-variant">
                {ETIQUETAS_ROL[rol]} · {email}
              </span>
            </span>
          </Link>

          <form action={cerrarSesion}>
            <button
              type="submit"
              title="Cerrar sesión"
              className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-on-surface-variant transition-colors hover:bg-error-container hover:text-on-error-container"
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center">
                <svg
                  width="20" height="20" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth={1.8}
                  strokeLinecap="round" strokeLinejoin="round" aria-hidden
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="m16 17 5-5-5-5M21 12H9" />
                </svg>
              </span>
              <span className="whitespace-nowrap font-label-md text-[13px] font-semibold opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                Cerrar sesión
              </span>
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
