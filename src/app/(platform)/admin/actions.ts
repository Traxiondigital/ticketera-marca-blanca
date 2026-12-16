"use server";

import { revalidatePath, updateTag } from "next/cache";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/auth";
import { parsePercentToBps } from "@/lib/fees";
import { createSessionClient } from "@/lib/supabase/server";
import { tenantBrandTag } from "@/lib/tenancy/resolve";
import { formText, parseEmail } from "@/lib/validation";

// La base de datos vuelve a verificar que quien llama es superadmin y audita cada cambio.

export async function createTenant(_state: ActionState, formData: FormData): Promise<ActionState> {
  await requirePlatformAdmin();

  const name = formText(formData, "name");
  const slug = formText(formData, "slug").toLowerCase();
  const ownerEmail = parseEmail(formData.get("ownerEmail"));
  const feeBps = parsePercentToBps(formText(formData, "fee"));

  if (!name) return { error: "Ingresa el nombre de la productora." };
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) {
    return { error: "El subdominio debe tener entre 3 y 40 caracteres: letras minúsculas, números y guiones." };
  }
  if (!ownerEmail) return { error: "Ingresa un correo válido para el dueño." };
  if (feeBps === null) return { error: "La comisión debe ser un porcentaje entre 0 y 100." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("admin_create_tenant", {
    p_slug: slug,
    p_name: name,
    p_owner_email: ownerEmail,
    p_fee_bps: feeBps,
  });
  if (error) {
    if (error.code === "23505") return { error: "Ese subdominio ya está en uso." };
    if (error.code === "23514") return { error: "Ese subdominio está reservado o los datos no son válidos." };
    return { error: dbErrorMessage(error) };
  }

  revalidatePath("/admin");
  return { ok: `Productora creada. ${ownerEmail} obtiene acceso al iniciar sesión con ese correo.` };
}

export async function setTenantFee(tenantId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  await requirePlatformAdmin();

  const feeBps = parsePercentToBps(formText(formData, "fee"));
  if (feeBps === null) return { error: "Porcentaje inválido." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("admin_set_tenant_fee", { p_tenant_id: tenantId, p_fee_bps: feeBps });
  if (error) return { error: dbErrorMessage(error) };

  revalidatePath("/admin");
  return { ok: "Comisión actualizada." };
}

export async function setTenantStatus(tenantId: string, slug: string, status: "active" | "suspended"): Promise<void> {
  await requirePlatformAdmin();

  const supabase = await createSessionClient();
  await supabase.rpc("admin_set_tenant_status", { p_tenant_id: tenantId, p_status: status });

  // La página pública deja de resolverse (o vuelve) de inmediato.
  updateTag(tenantBrandTag(slug));
  revalidatePath("/admin");
}
