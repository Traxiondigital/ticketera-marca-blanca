import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { ui } from "@/components/ui";
import { ROLE_LABELS, requireTenantAccess, type TenantRole } from "@/lib/auth";
import { env } from "@/lib/env";
import { createSessionClient } from "@/lib/supabase/server";
import { inviteMember, removeMember, revokeInvitation } from "./actions";

export const metadata: Metadata = { title: "Equipo" };

export default async function TeamPage({ params }: PageProps<"/panel/[slug]/equipo">) {
  const { slug } = await params;
  const { tenant, role, user } = await requireTenantAccess(slug);
  const supabase = await createSessionClient();

  const canManage = role === null || role === "owner" || role === "admin";
  const canInviteAdmins = role === null || role === "owner";
  const canRemove = role === "owner";

  const [{ data: members }, { data: invitations }] = await Promise.all([
    supabase.rpc("list_tenant_members", { p_tenant_id: tenant.id }),
    canManage
      ? supabase
          .from("tenant_invitations")
          .select("id, email, role")
          .eq("tenant_id", tenant.id)
          .is("accepted_at", null)
          .order("created_at")
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href={`/panel/${tenant.slug}`} className={`${ui.muted} underline-offset-4 hover:underline`}>
          ← {tenant.name}
        </Link>
        <h1 className={ui.h1}>Equipo</h1>
      </div>

      <section className={`${ui.card} flex flex-col gap-3`}>
        <h2 className={ui.h2}>Personas con acceso</h2>
        <ul className="divide-y divide-zinc-100">
          {(members ?? []).map((member) => (
            <li key={member.user_id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-zinc-900">
                  {member.email}
                  {member.user_id === user.id ? " (tú)" : ""}
                </p>
                <p className={ui.muted}>{ROLE_LABELS[member.role as TenantRole]}</p>
              </div>
              {canRemove && member.role !== "owner" ? (
                <form action={removeMember.bind(null, tenant.slug, member.user_id)}>
                  <button type="submit" className={ui.buttonSecondary}>
                    Quitar
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {canManage ? (
        <>
          <section className={`${ui.card} flex flex-col gap-3`}>
            <h2 className={ui.h2}>Invitaciones pendientes</h2>
            {invitations && invitations.length > 0 ? (
              <ul className="divide-y divide-zinc-100">
                {invitations.map((invitation) => (
                  <li key={invitation.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900">{invitation.email}</p>
                      <p className={ui.muted}>{ROLE_LABELS[invitation.role as TenantRole]}</p>
                    </div>
                    <form action={revokeInvitation.bind(null, tenant.slug, invitation.id)}>
                      <button type="submit" className={ui.buttonSecondary}>
                        Anular
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={ui.muted}>No hay invitaciones pendientes.</p>
            )}
          </section>

          <section className={`${ui.card} flex flex-col gap-3`}>
            <div className="flex flex-col gap-1">
              <h2 className={ui.h2}>Invitar a alguien</h2>
              <p className={ui.muted}>
                La persona obtiene acceso al iniciar sesión en {env.appUrl.replace(/^https?:\/\//, "")}/login con el
                correo que indiques aquí.
              </p>
            </div>
            <ActionForm action={inviteMember.bind(null, tenant.slug)} submitLabel="Invitar">
              <label className={ui.label}>
                Correo
                <input name="email" type="email" inputMode="email" required placeholder="persona@correo.cl" className={ui.input} />
              </label>
              <label className={ui.label}>
                Rol
                <select name="role" defaultValue="staff" className={ui.input}>
                  <option value="staff">Staff: opera la puerta y las ventas</option>
                  {canInviteAdmins ? <option value="admin">Administrador: gestiona eventos y equipo</option> : null}
                </select>
              </label>
            </ActionForm>
          </section>
        </>
      ) : null}
    </>
  );
}
