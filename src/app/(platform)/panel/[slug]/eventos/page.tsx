import type { Metadata } from "next";
import Link from "next/link";
import { ui } from "@/components/ui";
import { requireTenantAccess } from "@/lib/auth";
import { formatEventDate } from "@/lib/datetime";
import { createSessionClient } from "@/lib/supabase/server";
import { EventStatusBadge } from "./event-fields";

export const metadata: Metadata = { title: "Eventos" };

export default async function EventsPage({ params }: PageProps<"/panel/[slug]/eventos">) {
  const { slug } = await params;
  const { tenant, role } = await requireTenantAccess(slug);
  const canEdit = role === "owner" || role === "admin";

  const supabase = await createSessionClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, title, starts_at, venue_name, status")
    .eq("tenant_id", tenant.id)
    .order("starts_at", { ascending: false });

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href={`/panel/${tenant.slug}`} className={`${ui.muted} underline-offset-4 hover:underline`}>
          ← {tenant.name}
        </Link>
        <div className="flex items-center justify-between gap-3">
          <h1 className={ui.h1}>Eventos</h1>
          {canEdit ? (
            <Link href={`/panel/${tenant.slug}/eventos/nuevo`} className={ui.button}>
              Crear evento
            </Link>
          ) : null}
        </div>
      </div>

      {events && events.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {events.map((event) => (
            <li key={event.id}>
              <Link
                href={`/panel/${tenant.slug}/eventos/${event.id}`}
                className={`${ui.card} flex items-center justify-between gap-3 hover:border-zinc-400`}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-zinc-900">{event.title}</p>
                  <p className={ui.muted}>
                    {formatEventDate(event.starts_at)}
                    {event.venue_name ? ` · ${event.venue_name}` : ""}
                  </p>
                </div>
                <EventStatusBadge status={event.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={ui.card}>Todavía no hay eventos.{canEdit ? " Crea el primero para empezar a vender." : ""}</p>
      )}
    </>
  );
}
