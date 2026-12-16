import Link from "next/link";
import { ui } from "@/components/ui";
import { ROLE_LABELS, requireUser, type TenantRole } from "@/lib/auth";
import { createSessionClient } from "@/lib/supabase/server";

export default async function PanelHomePage() {
  const user = await requireUser();
  const supabase = await createSessionClient();
  const { data: memberships } = await supabase
    .from("tenant_members")
    .select("role, tenants (slug, name)")
    .eq("user_id", user.id);

  return (
    <>
      <h1 className={ui.h1}>Tus productoras</h1>
      {memberships && memberships.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {memberships.map(({ role, tenants }) => (
            <li key={tenants.slug}>
              <Link href={`/panel/${tenants.slug}`} className={`${ui.card} flex items-center justify-between hover:border-zinc-400`}>
                <span className="font-medium text-zinc-900">{tenants.name}</span>
                <span className={ui.muted}>{ROLE_LABELS[role as TenantRole]}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={ui.card}>
          Tu correo <strong>{user.email}</strong> todavía no tiene acceso a ninguna productora. Pídele a quien
          administra la productora que te invite con este mismo correo y vuelve a iniciar sesión.
        </p>
      )}
    </>
  );
}
