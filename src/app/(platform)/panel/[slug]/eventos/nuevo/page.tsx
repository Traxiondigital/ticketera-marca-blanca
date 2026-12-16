import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ui } from "@/components/ui";
import { requireTenantAccess } from "@/lib/auth";
import { createEvent } from "../actions";
import { EventFields } from "../event-fields";

export const metadata: Metadata = { title: "Crear evento" };

export default async function NewEventPage({ params }: PageProps<"/panel/[slug]/eventos/nuevo">) {
  const { slug } = await params;
  const { tenant, role } = await requireTenantAccess(slug);
  if (role !== "owner" && role !== "admin") notFound();

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href={`/panel/${tenant.slug}/eventos`} className={`${ui.muted} underline-offset-4 hover:underline`}>
          ← Eventos
        </Link>
        <h1 className={ui.h1}>Crear evento</h1>
        <p className={ui.muted}>Se crea como borrador. Podrás agregar el flyer y las entradas antes de publicarlo.</p>
      </div>
      <section className={ui.card}>
        <ActionForm action={createEvent.bind(null, tenant.slug)} submitLabel="Crear evento">
          <EventFields />
        </ActionForm>
      </section>
    </>
  );
}
