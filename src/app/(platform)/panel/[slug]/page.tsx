import Link from "next/link";
import { ui } from "@/components/ui";
import { ROLE_LABELS, requireTenantAccess } from "@/lib/auth";
import { env } from "@/lib/env";

export default async function TenantPanelPage({ params }: PageProps<"/panel/[slug]">) {
  const { slug } = await params;
  const { tenant, role } = await requireTenantAccess(slug);
  const publicUrl = `${env.appUrl.startsWith("https") ? "https" : "http"}://${tenant.slug}.${env.rootDomain}`;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className={ui.h1}>{tenant.name}</h1>
        <p className={ui.muted}>
          {role ? `Tu rol: ${ROLE_LABELS[role]}` : "Estás viendo esta productora como superadmin"}
          {tenant.status === "suspended" ? " · Productora suspendida" : ""}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <a href={publicUrl} className={`${ui.card} flex flex-col gap-1 hover:border-zinc-400`}>
          <span className={ui.h2}>Página pública</span>
          <span className={ui.muted}>{publicUrl.replace(/^https?:\/\//, "")}</span>
        </a>
        <Link href={`/panel/${tenant.slug}/eventos`} className={`${ui.card} flex flex-col gap-1 hover:border-zinc-400`}>
          <span className={ui.h2}>Eventos</span>
          <span className={ui.muted}>Crea, edita y publica tus eventos</span>
        </Link>
        <Link href={`/panel/${tenant.slug}/equipo`} className={`${ui.card} flex flex-col gap-1 hover:border-zinc-400`}>
          <span className={ui.h2}>Equipo</span>
          <span className={ui.muted}>Personas con acceso e invitaciones</span>
        </Link>
      </div>
    </>
  );
}
