import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/**
 * Cliente con la sesión de quien hace la petición. Todas las consultas pasan por RLS
 * con sus permisos. Usar en Server Components, Server Actions y Route Handlers.
 */
export async function createSessionClient() {
  const cookieStore = await cookies();

  return createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Desde un Server Component no se pueden escribir cookies; el proxy
          // ya se encarga de renovar la sesión en cada petición.
        }
      },
    },
  });
}
