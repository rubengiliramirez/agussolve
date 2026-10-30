import { FormularioRecuperar } from '@/components/FormulariosAcceso';
import { PantallaAcceso } from '@/components/PantallaAcceso';

export default async function RecuperarPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <PantallaAcceso
      titulo="Recuperar contraseña"
      subtitulo="Te enviaremos un enlace para crear una contraseña nueva."
    >
      <FormularioRecuperar enlaceCaducado={error === 'enlace'} />
    </PantallaAcceso>
  );
}
