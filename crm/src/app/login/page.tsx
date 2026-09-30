import { FormularioLogin, PantallaAcceso } from '@/components/FormulariosAcceso';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const { redirect } = await searchParams;

  return (
    <PantallaAcceso titulo="Acceso al CRM" subtitulo="Área privada del equipo comercial.">
      <FormularioLogin redirect={redirect} />
    </PantallaAcceso>
  );
}
