import { Campo, claseInput } from '@/components/ui';
import type { Contacto, Empresa } from '@/types/database';

/** Campos del formulario de contacto, reutilizados por el alta y la edición. */
export function CamposContacto({
  empresas, contacto,
}: {
  empresas: Empresa[];
  contacto?: Contacto;
}) {
  return (
    <>
      {contacto && <input type="hidden" name="id" value={contacto.id} />}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Nombre *" nombre="nombre">
          <input id="nombre" name="nombre" required defaultValue={contacto?.nombre} className={claseInput} />
        </Campo>
        <Campo etiqueta="Apellidos" nombre="apellidos">
          <input id="apellidos" name="apellidos" defaultValue={contacto?.apellidos ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Email *" nombre="email">
          <input id="email" name="email" type="email" required defaultValue={contacto?.email} className={claseInput} />
        </Campo>
        <Campo etiqueta="Cargo" nombre="cargo">
          <input id="cargo" name="cargo" defaultValue={contacto?.cargo ?? ''} className={claseInput} placeholder="CTO" />
        </Campo>
        <Campo etiqueta="Teléfono" nombre="telefono">
          <input id="telefono" name="telefono" defaultValue={contacto?.telefono ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Móvil" nombre="movil">
          <input id="movil" name="movil" defaultValue={contacto?.movil ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Empresa" nombre="empresa_id">
          <select id="empresa_id" name="empresa_id" defaultValue={contacto?.empresa_id ?? ''} className={claseInput}>
            <option value="">Sin asignar</option>
            {empresas.map((e) => (
              <option key={e.id} value={e.id}>{e.nombre}</option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="LinkedIn" nombre="linkedin">
          <input id="linkedin" name="linkedin" defaultValue={contacto?.linkedin ?? ''} className={claseInput} />
        </Campo>
      </div>

      <label className="flex items-center gap-2 font-label-md text-[13px] text-primary">
        <input type="checkbox" name="es_principal" defaultChecked={contacto?.es_principal} className="h-4 w-4 rounded" />
        Es el contacto principal de la empresa
      </label>

      <Campo etiqueta="Notas" nombre="notas">
        <textarea id="notas" name="notas" rows={3} defaultValue={contacto?.notas ?? ''} className={`${claseInput} resize-none`} />
      </Campo>
    </>
  );
}
