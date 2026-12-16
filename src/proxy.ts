import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { refreshSession } from "@/lib/supabase/session";
import { classifyHost } from "@/lib/tenancy/host";

/**
 * Enruta por host:
 * - plataforma (dominio raíz): panel, superadmin e inicio de sesión, con sesión de staff;
 * - productora (subdominio o dominio propio): se reescribe a /t/<clave>/..., sin sesión.
 */
export async function proxy(request: NextRequest) {
  const target = classifyHost(request.headers.get("host") ?? "", env.rootDomain);
  const { pathname } = request.nextUrl;

  if (target.kind === "platform") {
    // Las rutas internas de productora no se sirven desde el dominio de la plataforma.
    if (pathname === "/t" || pathname.startsWith("/t/")) {
      return new NextResponse(null, { status: 404 });
    }
    return refreshSession(request);
  }

  const url = request.nextUrl.clone();
  url.pathname = `/t/${target.key}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // El banco de pruebas de Mercado Pago (Fase 0.3) no depende del host ni de la sesión.
  matcher: ["/((?!api/mp-sandbox|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)"],
};
