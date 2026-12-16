import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { ui } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { formatBps } from "@/lib/fees";
import { createSessionClient } from "@/lib/supabase/server";
import { createTenant, setTenantFee, setTenantStatus } from "./actions";

export default async function AdminPage() {
  await requirePlatformAdmin();
  const supabase = await createSessionClient();
  const { data: tenants } = await supabase
    .from("tenants")
    .select("id, slug, name, status, fee_bps")
    .order("created_at", { ascending: false });

  const rootDomain = env.rootDomain;

  return (
    <>
      <h1 className={ui.h1}>Productoras</h1>

      <section className="flex flex-col gap-3">
        {tenants && tenants.length > 0 ? (
          tenants.map((tenant) => {
            const suspended = tenant.status === "suspended";
            return (
              <article key={tenant.id} className={`${ui.card} flex flex-col gap-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className={ui.h2}>
                      {tenant.name}
                      {suspended ? (
                        <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                          Suspendida
                        </span>
                      ) : null}
                    </h2>
                    <p className={ui.muted}>
                      {tenant.slug}.{rootDomain} · Comisión {formatBps(tenant.fee_bps)} + IVA
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/panel/${tenant.slug}`} className={ui.buttonSecondary}>
                      Ver panel
                    </Link>
                    <form action={setTenantStatus.bind(null, tenant.id, tenant.slug, suspended ? "active" : "suspended")}>
                      <button type="submit" className={ui.buttonSecondary}>
                        {suspended ? "Reactivar" : "Suspender"}
                      </button>
                    </form>
                  </div>
                </div>
                <ActionForm
                  action={setTenantFee.bind(null, tenant.id)}
                  submitLabel="Cambiar comisión"
                  variant="secondary"
                  className="flex flex-wrap items-center gap-2"
                >
                  <label className="flex items-center gap-2 text-sm text-zinc-700">
                    Comisión (%)
                    <input
                      name="fee"
                      inputMode="decimal"
                      required
                      defaultValue={formatBps(tenant.fee_bps).replace("%", "")}
                      className={ui.inputCompact}
                    />
                  </label>
                </ActionForm>
              </article>
            );
          })
        ) : (
          <p className={ui.card}>Todavía no hay productoras.</p>
        )}
      </section>

      <section className={`${ui.card} flex flex-col gap-4`}>
        <h2 className={ui.h2}>Crear productora</h2>
        <ActionForm action={createTenant} submitLabel="Crear productora">
          <label className={ui.label}>
            Nombre
            <input name="name" required maxLength={80} placeholder="Club Noche" className={ui.input} />
          </label>
          <label className={ui.label}>
            Subdominio
            <span className="flex items-center gap-2">
              <input name="slug" required maxLength={40} placeholder="club-noche" autoCapitalize="none" className={ui.input} />
              <span className="shrink-0 text-sm font-normal text-zinc-500">.{rootDomain}</span>
            </span>
          </label>
          <label className={ui.label}>
            Correo del dueño
            <input name="ownerEmail" type="email" inputMode="email" required placeholder="dueno@clubnoche.cl" className={ui.input} />
          </label>
          <label className={ui.label}>
            Comisión de la plataforma (%, sin IVA)
            <input name="fee" inputMode="decimal" required defaultValue="4" className={ui.input} />
          </label>
        </ActionForm>
      </section>
    </>
  );
}
