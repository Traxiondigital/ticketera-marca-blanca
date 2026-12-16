import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ui } from "@/components/ui";
import { requireTenantAccess } from "@/lib/auth";
import { formatEventDate } from "@/lib/datetime";
import { flyerUrl } from "@/lib/flyers";
import { createSessionClient } from "@/lib/supabase/server";
import { deleteEvent, setEventStatus, updateEvent, uploadFlyer } from "../actions";
import { EventFields, EventStatusBadge } from "../event-fields";
import { SellablesSection } from "./sellables-section";

export const metadata: Metadata = { title: "Evento" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EventPage({ params }: PageProps<"/panel/[slug]/eventos/[eventId]">) {
  const { slug, eventId } = await params;
  const { tenant, role } = await requireTenantAccess(slug);
  if (!UUID.test(eventId)) notFound();

  const supabase = await createSessionClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, title, description, venue_name, venue_address, starts_at, ends_at, flyer_path, status")
    .eq("id", eventId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  if (!event) notFound();

  const canEdit = role === "owner" || role === "admin";
  const cancelled = event.status === "cancelled";

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href={`/panel/${tenant.slug}/eventos`} className={`${ui.muted} underline-offset-4 hover:underline`}>
          ← Eventos
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className={ui.h1}>{event.title}</h1>
          <EventStatusBadge status={event.status} />
        </div>
        <p className={ui.muted}>{formatEventDate(event.starts_at)}</p>
      </div>

      {canEdit && !cancelled ? (
        <section className={`${ui.card} flex flex-col gap-3`}>
          <h2 className={ui.h2}>Publicación</h2>
          {event.status === "draft" ? (
            <>
              <p className={ui.muted}>El evento está en borrador: solo tu equipo puede verlo.</p>
              <div className="flex flex-wrap gap-4">
                <ActionForm action={setEventStatus.bind(null, tenant.slug, event.id, "published")} submitLabel="Publicar evento" />
                <ActionForm
                  action={deleteEvent.bind(null, tenant.slug, event.id)}
                  submitLabel="Eliminar borrador"
                  variant="secondary"
                />
              </div>
            </>
          ) : (
            <>
              <p className={ui.muted}>El evento está publicado y visible en tu página.</p>
              <ActionForm
                action={setEventStatus.bind(null, tenant.slug, event.id, "draft")}
                submitLabel="Volver a borrador"
                variant="secondary"
              />
            </>
          )}
        </section>
      ) : null}

      <SellablesSection slug={tenant.slug} tenantId={tenant.id} eventId={event.id} canEdit={canEdit && !cancelled} />

      <section className={`${ui.card} flex flex-col gap-4`}>
        <h2 className={ui.h2}>Flyer</h2>
        {event.flyer_path ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagen servida desde Storage
          <img src={flyerUrl(event.flyer_path)} alt={`Flyer de ${event.title}`} className="max-h-96 w-auto self-start rounded-lg" />
        ) : (
          <p className={ui.muted}>Este evento todavía no tiene flyer.</p>
        )}
        {canEdit ? (
          <ActionForm
            action={uploadFlyer.bind(null, tenant.slug, event.id)}
            submitLabel={event.flyer_path ? "Reemplazar flyer" : "Subir flyer"}
            variant="secondary"
          >
            <label className={ui.label}>
              Imagen JPG, PNG o WebP de hasta 4 MB
              <input name="flyer" type="file" accept="image/jpeg,image/png,image/webp" required className="text-sm font-normal" />
            </label>
          </ActionForm>
        ) : null}
      </section>

      <section className={`${ui.card} flex flex-col gap-4`}>
        <h2 className={ui.h2}>Datos del evento</h2>
        {canEdit ? (
          <ActionForm action={updateEvent.bind(null, tenant.slug, event.id)} submitLabel="Guardar cambios">
            <EventFields event={event} />
          </ActionForm>
        ) : (
          <EventFields event={event} disabled />
        )}
      </section>
    </>
  );
}
