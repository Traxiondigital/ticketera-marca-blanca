import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Cliente anónimo, sin sesión ni cookies. Solo ve lo que el público puede ver,
 * así que sus resultados se pueden guardar en caché sin riesgo.
 */
export function createPublicClient() {
  return createClient<Database>(env.supabaseUrl, env.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
