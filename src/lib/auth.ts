import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createSessionClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string };
export type TenantRole = "owner" | "admin" | "staff";

/** Persona con sesión iniciada, o null. Se valida el token en cada petición. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export const isPlatformAdmin = cache(async (): Promise<boolean> => {
  const user = await getCurrentUser();
  if (!user) return false;
  const supabase = await createSessionClient();
  // RLS: cada persona solo ve su propia fila en platform_admins.
  const { data } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return data !== null;
});

/** Exige ser superadmin. Para cualquier otra persona la página no existe. */
export async function requirePlatformAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!(await isPlatformAdmin())) notFound();
  return user;
}

export type TenantAccess = {
  user: CurrentUser;
  tenant: {
    id: string;
    slug: string;
    name: string;
    status: string;
    feeBps: number;
    serviceFeeMode: string;
    primaryColor: string;
  };
  /** Rol en la productora; null si entra como superadmin sin ser parte del equipo. */
  role: TenantRole | null;
};

/**
 * Productora del panel según el slug de la URL. RLS garantiza que solo la encuentra
 * quien es parte de su equipo (o el superadmin); para el resto no existe.
 */
export const requireTenantAccess = cache(async (slug: string): Promise<TenantAccess> => {
  const user = await requireUser();
  const supabase = await createSessionClient();

  const { data: tenant } = await supabase
    .from("tenants")
    .select("id, slug, name, status, fee_bps, service_fee_mode, primary_color")
    .eq("slug", slug)
    .maybeSingle();
  if (!tenant) notFound();

  const { data: membership } = await supabase
    .from("tenant_members")
    .select("role")
    .eq("tenant_id", tenant.id)
    .eq("user_id", user.id)
    .maybeSingle();

  return {
    user,
    tenant: {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      status: tenant.status,
      feeBps: tenant.fee_bps,
      serviceFeeMode: tenant.service_fee_mode,
      primaryColor: tenant.primary_color,
    },
    role: (membership?.role as TenantRole | undefined) ?? null,
  };
});

export const ROLE_LABELS: Record<TenantRole, string> = {
  owner: "Dueño",
  admin: "Administrador",
  staff: "Staff",
};
