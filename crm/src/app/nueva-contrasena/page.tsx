import { FormularioNuevaContrasena, PantallaAcceso } from '@/components/FormulariosAcceso';

/** Protegida por el middleware: solo se llega con sesión (desde el email o desde Mi perfil). */
export default function NuevaContrasenaPage() {
  return (
    <PantallaAcceso titulo="Nueva contraseña" subtitulo="Elige una contraseña que no uses en otros sitios.">
      <FormularioNuevaContrasena />
    </PantallaAcceso>
  );
}
