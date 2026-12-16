import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { createSessionClient } from "@/lib/supabase/server";

/**
 * Destino del enlace de acceso: canjea el código por una sesión, acepta las
 * invitaciones pendientes del correo verificado y entra al panel.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(`${env.appUrl}/login?error=enlace`);

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${env.appUrl}/login?error=enlace`);

  await supabase.rpc("accept_pending_invitations");

  return NextResponse.redirect(`${env.appUrl}/panel`);
}
