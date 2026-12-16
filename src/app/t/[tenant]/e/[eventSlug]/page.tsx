import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatLongDate, formatTime } from "@/lib/datetime";
import { flyerUrl } from "@/lib/flyers";
import { getEventOffer, getPublicEvent } from "@/lib/public-events";
import { resolveTenantBrand } from "@/lib/tenancy/resolve";
import { reserveOrder } from "./actions";
import { PurchaseForm } from "./purchase-form";

async function loadEvent(params: PageProps<"/t/[tenant]/e/[eventSlug]">["params"]) {
  const { tenant, eventSlug } = await params;
  const brand = await resolveTenantBrand(decodeURIComponent(tenant));
  if (!brand) return null;
  const event = await getPublicEvent(brand.id, eventSlug);
  return event ? { brand, event } : null;
}

export async function generateMetadata({ params }: PageProps<"/t/[tenant]/e/[eventSlug]">): Promise<Metadata> {
  const loaded = await loadEvent(params);
  if (!loaded) return {};
  const { event } = loaded;
  return {
    title: event.title,
    description: event.description.slice(0, 160) || undefined,
    openGraph: event.flyer_path ? { images: [flyerUrl(event.flyer_path)] } : undefined,
  };
}

export default async function EventPage({ params }: PageProps<"/t/[tenant]/e/[eventSlug]">) {
  const loaded = await loadEvent(params);
  if (!loaded) notFound();
  const { event } = loaded;
  const offer = await getEventOffer(event.id);

  return (
    <article className="flex flex-col gap-6">
      <Link href="/" className="text-sm text-zinc-500 underline-offset-4 hover:underline">
        ← Todos los eventos
      </Link>

      {event.flyer_path ? (
        // eslint-disable-next-line @next/next/no-img-element -- imagen servida desde Storage
        <img src={flyerUrl(event.flyer_path)} alt={`Flyer de ${event.title}`} className="w-full rounded-2xl" />
      ) : null}

      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-900">{event.title}</h1>
        <p className="text-base first-letter:uppercase text-zinc-700">
          {formatLongDate(event.starts_at)} · {formatTime(event.starts_at)} hrs
        </p>
        {event.venue_name || event.venue_address ? (
          <p className="text-base text-zinc-600">{[event.venue_name, event.venue_address].filter(Boolean).join(" · ")}</p>
        ) : null}
      </header>

      {event.description ? <p className="whitespace-pre-line text-base leading-relaxed text-zinc-700">{event.description}</p> : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold text-zinc-900">Entradas</h2>
        {!offer || offer.items.length === 0 ? (
          <p className="text-zinc-600">Las entradas de este evento aún no están a la venta.</p>
        ) : !offer.sales_open ? (
          <p className="text-zinc-600">La venta de este evento ya cerró.</p>
        ) : (
          <PurchaseForm offer={offer} action={reserveOrder.bind(null, event.id)} />
        )}
      </section>
    </article>
  );
}
