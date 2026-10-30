import { FormularioNuevaContrasena } from '@/components/FormulariosAcceso';
import { PantallaAcceso } from '@/components/PantallaAcceso';

/**
 * Protegida por el middleware: solo se llega con sesión (desde el email de
 * recuperación, desde Mi perfil o, con ?primera=1, en la primera entrada de
 * una cuenta creada por RRHH con contraseña temporal).
 */
export default async function NuevaContrasenaPage({
  searchParams,
}: {
  searchParams: Promise<{ primera?: string }>;
}) {
  const primera = (await searchParams).primera === '1';
  return (
    <PantallaAcceso
      titulo={primera ? 'Elige tu contraseña' : 'Nueva contraseña'}
      subtitulo={primera
        ? 'Es tu primera entrada con la contraseña temporal que te dio RRHH. Elige una propia para seguir.'
        : 'Elige una contraseña que no uses en otros sitios.'}
    >
      <FormularioNuevaContrasena />
    </PantallaAcceso>
  );
}
