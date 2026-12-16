"use server";

import { revalidatePath } from "next/cache";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { requireTenantAccess } from "@/lib/auth";
import { createSessionClient } from "@/lib/supabase/server";
import { formText, parseEmail } from "@/lib/validation";

// Los permisos reales los aplica la base de datos (RLS y funciones); aquí solo se
// valida la forma de los datos y se traduce el resultado.

export async function inviteMember(slug: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const email = parseEmail(formData.get("email"));
  const role = formText(formData, "role");
  if (!email) return { error: "Ingresa un correo válido." };
  if (!["admin", "staff"].includes(role)) return { error: "Elige un rol." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("invite_member", { p_tenant_id: tenant.id, p_email: email, p_role: role });
  if (error) return { error: dbErrorMessage(error) };

  revalidatePath(`/panel/${slug}/equipo`);
  return { ok: `Invitación creada. Pídele a ${email} que inicie sesión con ese correo.` };
}

export async function revokeInvitation(slug: string, invitationId: string): Promise<void> {
  await requireTenantAccess(slug);
  const supabase = await createSessionClient();
  await supabase.from("tenant_invitations").delete().eq("id", invitationId);
  revalidatePath(`/panel/${slug}/equipo`);
}

export async function removeMember(slug: string, userId: string): Promise<void> {
  const { tenant } = await requireTenantAccess(slug);
  const supabase = await createSessionClient();
  await supabase.from("tenant_members").delete().eq("tenant_id", tenant.id).eq("user_id", userId);
  revalidatePath(`/panel/${slug}/equipo`);
}
