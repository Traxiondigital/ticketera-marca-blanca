import Link from "next/link";
import { notFound } from "next/navigation";
import { formatLongDate, formatTime } from "@/lib/datetime";
import { flyerUrl } from "@/lib/flyers";
import { listUpcomingEvents } from "@/lib/public-events";
import { resolveTenantBrand } from "@/lib/tenancy/resolve";

export default async function TenantHomePage({ params }: PageProps<"/t/[tenant]">) {
  const { tenant } = await params;
  const brand = await resolveTenantBrand(decodeURIComponent(tenant));
  if (!brand) notFound();

  const events = await listUpcomingEvents(brand.id);

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Próximos eventos</h1>
      {events.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {events.map((event) => (
            <li key={event.id}>
              <Link
                href={`/e/${event.slug}`}
                className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white transition-shadow hover:shadow-md"
              >
                {event.flyer_path ? (
                  // eslint-disable-next-line @next/next/no-img-element -- imagen servida desde Storage
                  <img src={flyerUrl(event.flyer_path)} alt="" className="aspect-[4/5] w-full object-cover" loading="lazy" />
                ) : (
                  <div className="flex aspect-[4/5] w-full items-center justify-center bg-(--brand) p-6 text-center text-2xl font-semibold text-(--brand-contrast)">
                    {event.title}
                  </div>
                )}
                <div className="flex flex-col gap-1 p-4">
                  <p className="text-lg font-semibold leading-tight text-zinc-900">{event.title}</p>
                  <p className="text-sm first-letter:uppercase text-zinc-600">
                    {formatLongDate(event.starts_at)} · {formatTime(event.starts_at)} hrs
                  </p>
                  {event.venue_name ? <p className="text-sm text-zinc-500">{event.venue_name}</p> : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-zinc-600">Pronto publicaremos nuevos eventos.</p>
      )}
    </section>
  );
}
