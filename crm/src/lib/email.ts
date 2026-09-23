
/**
 * Envío de correo a través de Resend.
 *
 * Se usa `fetch` contra su API REST en vez del SDK para no añadir una
 * dependencia más al proyecto: es una única petición HTTP.
 *
 * Variables de entorno (ninguna lleva NEXT_PUBLIC_: son secretas y solo
 * deben existir en el servidor):
 *   RESEND_API_KEY   -> clave de api.resend.com
 *   RESEND_FROM      -> remitente verificado, p. ej. "AgusSolve <onboarding@resend.dev>"
 *
 * Si RESEND_API_KEY no está definida, la función NO lanza error: devuelve
 * `simulado: true`. Así el CRM funciona en local y en la defensa aunque no
 * tengas la cuenta dada de alta, y el registro de automatizaciones lo deja
 * anotado con claridad.
 */

export interface ResultadoEnvio {
  ok: boolean;
  simulado: boolean;
  detalle: string;
}

export async function enviarEmail(params: {
  para: string;
  asunto: string;
  cuerpo: string;
}): Promise<ResultadoEnvio> {
  const apiKey = process.env.RESEND_API_KEY;
  const remitente = process.env.RESEND_FROM ?? 'AgusSolve <onboarding@resend.dev>';

  if (!apiKey) {
    return {
      ok: true,
      simulado: true,
      detalle: `Simulado (falta RESEND_API_KEY) → ${params.para}: "${params.asunto}"`,
    };
  }

  try {
    const respuesta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: remitente,
        to: [params.para],
        subject: params.asunto,
        text: params.cuerpo,
        html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#0f172a;white-space:pre-wrap">${escaparHtml(params.cuerpo)}</div>`,
      }),
    });

    if (!respuesta.ok) {
      const texto = await respuesta.text();
      return { ok: false, simulado: false, detalle: `Resend ${respuesta.status}: ${texto.slice(0, 300)}` };
    }

    const datos = (await respuesta.json()) as { id?: string };
    return { ok: true, simulado: false, detalle: `Enviado a ${params.para} (id ${datos.id ?? 'sin id'})` };
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'error desconocido';
    return { ok: false, simulado: false, detalle: `Fallo de red al enviar: ${mensaje}` };
  }
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
