/**
 * Decide a quién pertenece una petición según su host:
 * - el dominio raíz (y www) es la plataforma: panel, superadmin e inicio de sesión;
 * - un subdominio directo del raíz es una productora, identificada por su slug;
 * - cualquier otro host se trata como dominio propio de una productora.
 */
export type HostTarget =
  | { kind: "platform" }
  | { kind: "tenant"; key: string };

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

function hostnameOf(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

export function classifyHost(host: string, rootDomain: string): HostTarget {
  const hostname = hostnameOf(host);
  const root = hostnameOf(rootDomain);

  if (hostname === root || hostname === `www.${root}`) {
    return { kind: "platform" };
  }
  // Despliegues de vista previa de Vercel: siempre son la plataforma.
  if (hostname.endsWith(".vercel.app")) {
    return { kind: "platform" };
  }

  if (hostname.endsWith(`.${root}`)) {
    const label = hostname.slice(0, -(root.length + 1));
    if (SLUG_PATTERN.test(label)) {
      return { kind: "tenant", key: label };
    }
  }

  // Dominio propio: la clave es el hostname completo (siempre contiene un punto;
  // un slug nunca lo contiene, así que no se confunden).
  return { kind: "tenant", key: hostname };
}

/** Una clave de productora es un dominio propio si contiene un punto; si no, es un slug. */
export function isCustomDomainKey(key: string): boolean {
  return key.includes(".");
}
