import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { env } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Cliente con la sesión de quien hace la petición. Todas las consultas pasan por RLS
 * con sus permisos. Usar en Server Components, Server Actions y Route Handlers.
 */
export async function createSessionClient() {
  // Solo existe dentro de una petición real: nada que dependa de la sesión se prerenderiza.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(env.supabaseUrl, env.supabasePublishableKey, {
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
