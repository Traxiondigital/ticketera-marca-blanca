import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { isCustomDomainKey } from "./host";

export type TenantBrand = {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
};

/** Etiqueta de caché de la marca de una productora, para invalidarla al editarla. */
export function tenantBrandTag(key: string): string {
  return `tenant-brand:${key}`;
}

/**
 * Datos de marca de una productora activa a partir de la clave del host
 * (slug o dominio propio). Devuelve null si no existe o está suspendida.
 */
export async function resolveTenantBrand(key: string): Promise<TenantBrand | null> {
  "use cache";
  cacheTag(tenantBrandTag(key));
  cacheLife("minutes");

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .rpc("resolve_tenant", isCustomDomainKey(key) ? { p_hostname: key } : { p_slug: key })
    .maybeSingle<{ id: string; slug: string; name: string; logo_url: string | null; primary_color: string }>();

  if (error) throw new Error(`No se pudo resolver la productora: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    logoUrl: data.logo_url,
    primaryColor: data.primary_color,
  };
}
