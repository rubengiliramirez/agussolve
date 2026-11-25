import { html, type HtmlSeguro } from '@/lib/web/html';
import { direccionPostal } from '@/lib/web/plantillas/comun';
import type { EmpresaWeb } from '@/lib/web/tipos';

/**
 * Páginas legales que se generan solas con los datos de la empresa (DW14).
 * Si falta un dato, sale marcado como «[pendiente]», igual que en la landing,
 * y la ficha de la web avisa antes de publicar.
 *
 * Son textos orientativos para una web informativa con formulario de
 * contacto (LSSI y RGPD). Cada cliente debería revisarlos con su asesoría.
 */

function dato(valor: string | null | undefined): HtmlSeguro {
  const v = (valor ?? '').trim();
  return v ? html`${v}` : html`<mark class="pendiente">[pendiente]</mark>`;
}

/** Datos que exige el aviso legal y que faltan en la ficha de la empresa. */
export function datosLegalesQueFaltan(e: EmpresaWeb): string[] {
  const faltan: string[] = [];
  if (!e.cif?.trim()) faltan.push('el CIF');
  if (!e.direccion?.trim()) faltan.push('el domicilio');
  if (!e.email?.trim()) faltan.push('el correo de facturación');
  return faltan;
}

export function avisoLegal(e: EmpresaWeb): HtmlSeguro {
  const domicilio = direccionPostal(e).replace(/\n/g, ', ');
  return html`<article class="legal">
<h1>Aviso legal</h1>
<h2>Titular de la web</h2>
<p>En cumplimiento de la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico (LSSI), se informa de que esta web pertenece a:</p>
<ul>
  <li>Titular: ${dato(e.nombre)}</li>
  <li>NIF/CIF: ${dato(e.cif)}</li>
  <li>Domicilio: ${dato(domicilio)}</li>
  <li>Correo electrónico: ${dato(e.email)}</li>
  ${e.telefono ? html`<li>Teléfono: ${e.telefono}</li>` : ''}
</ul>
<h2>Uso de la web</h2>
<p>Quien visita esta web se compromete a usarla de forma lícita. El titular no se hace responsable del mal uso que se haga de sus contenidos.</p>
<h2>Propiedad intelectual</h2>
<p>Los textos, imágenes y logotipos de esta web pertenecen a su titular o se usan con permiso. No se pueden reproducir sin autorización.</p>
<h2>Enlaces</h2>
<p>Los enlaces a otras webs se ofrecen como información. El titular no responde de sus contenidos.</p>
</article>`;
}

export function privacidad(e: EmpresaWeb): HtmlSeguro {
  return html`<article class="legal">
<h1>Política de privacidad</h1>
<h2>Responsable del tratamiento</h2>
<p>${dato(e.nombre)}, con NIF/CIF ${dato(e.cif)} y correo ${dato(e.email)}.</p>
<h2>Qué datos tratamos y para qué</h2>
<p>Los que nos envías con el formulario de contacto (nombre, correo, teléfono y mensaje), solo para responderte. No los usamos para enviarte publicidad.</p>
<h2>Legitimación</h2>
<p>Tu consentimiento, que das al marcar la casilla antes de enviar el formulario.</p>
<h2>Cuánto tiempo los guardamos</h2>
<p>El necesario para atender tu consulta y, después, los plazos que exija la ley.</p>
<h2>A quién se comunican</h2>
<p>A nadie, salvo obligación legal. La web la mantiene un proveedor tecnológico que trata los datos por cuenta del titular.</p>
<h2>Tus derechos</h2>
<p>Puedes pedir el acceso, la rectificación o la supresión de tus datos, y oponerte a su tratamiento, escribiendo a ${dato(e.email)}. También puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</p>
<h2>Cookies</h2>
<p>Esta web no usa cookies de seguimiento ni de publicidad.</p>
</article>`;
}
