"use server";

import type { ActionState } from "@/lib/action-state";
import { env } from "@/lib/env";
import { createSessionClient } from "@/lib/supabase/server";
import { parseEmail } from "@/lib/validation";

/** Envía un enlace de acceso al correo. No revela si el correo tiene o no acceso. */
export async function requestLoginLink(_state: ActionState, formData: FormData): Promise<ActionState> {
  const email = parseEmail(formData.get("email"));
  if (!email) return { error: "Ingresa un correo válido." };

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${env.appUrl}/auth/callback` },
  });

  if (error) {
    return {
      error:
        error.status === 429
          ? "Pediste demasiados enlaces. Espera unos minutos e inténtalo de nuevo."
          : "No pudimos enviar el enlace. Inténtalo de nuevo.",
    };
  }
  return { ok: "Te enviamos un enlace de acceso. Revisa tu correo y ábrelo en este mismo navegador." };
}
