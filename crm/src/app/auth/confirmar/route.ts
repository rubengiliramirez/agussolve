import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * Destino del enlace que llega por email (recuperar contraseña).
 *
 * Acepta los dos formatos que puede mandar Supabase:
 *  - `?code=…`  (plantilla por defecto, flujo PKCE). Solo funciona si el
 *    enlace se abre en el MISMO navegador desde el que se pidió.
 *  - `?token_hash=…&type=recovery` (plantilla personalizada). Funciona desde
 *    cualquier dispositivo: es la recomendada, ver README.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const siguiente = searchParams.get('next') ?? '/';
  const destino = siguiente.startsWith('/') && !siguiente.startsWith('//') ? siguiente : '/';

  const supabase = await createSupabaseServerClient();

  const tokenHash = searchParams.get('token_hash');
  const tipo = searchParams.get('type') as EmailOtpType | null;
  const codigo = searchParams.get('code');

  let ok = false;
  if (tokenHash && tipo) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo });
    ok = !error;
  } else if (codigo) {
    const { error } = await supabase.auth.exchangeCodeForSession(codigo);
    ok = !error;
  }

  if (!ok) {
    return NextResponse.redirect(`${origin}/recuperar?error=enlace`);
  }

  return NextResponse.redirect(`${origin}${destino}`);
}
