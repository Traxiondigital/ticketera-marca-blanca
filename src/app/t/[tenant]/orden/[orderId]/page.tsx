import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatClp } from "@/lib/clp";
import { formatLongDate, formatTime } from "@/lib/datetime";
import { getOrderSummary } from "@/lib/public-events";
import { resolveTenantBrand } from "@/lib/tenancy/resolve";

export const metadata: Metadata = { title: "Tu compra", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function OrderPage({ params }: PageProps<"/t/[tenant]/orden/[orderId]">) {
  const { tenant, orderId } = await params;
  const brand = await resolveTenantBrand(decodeURIComponent(tenant));
  if (!brand || !UUID.test(orderId)) notFound();

  const order = await getOrderSummary(orderId);
  // Una orden solo se muestra en el sitio de su propia productora.
  if (!order || order.tenant_id !== brand.id) notFound();

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          {order.status === "pending" ? "Tu reserva está lista" : order.status === "paid" ? "¡Compra confirmada!" : "Esta reserva ya no está vigente"}
        </h1>
        <p className="text-zinc-600">
          {order.event.title} · <span className="inline-block first-letter:uppercase">{formatLongDate(order.event.starts_at)}</span> ·{" "}
          {formatTime(order.event.starts_at)} hrs
        </p>
      </header>

      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4">
        <ul className="flex flex-col gap-2">
          {order.items.map((item) => (
            <li key={item.name} className="flex justify-between gap-3 text-sm text-zinc-700">
              <span>
                {item.quantity} × {item.name}
                {item.kind === "table" ? ` (${item.units_per_purchase} personas c/u)` : ""}
              </span>
              <span className="tabular-nums">{formatClp(item.line_total)}</span>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-1 border-t border-zinc-200 pt-3 text-sm text-zinc-700">
          {order.service_fee > 0 ? (
            <div className="flex justify-between">
              <dt>Cargo por servicio</dt>
              <dd className="tabular-nums">{formatClp(order.service_fee)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between text-base font-semibold text-zinc-900">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatClp(order.total)}</dd>
          </div>
        </dl>
      </div>

      {order.status === "pending" ? (
        <>
          <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            Guardamos tus entradas hasta las <strong>{order.expires_at ? formatTime(order.expires_at) : ""} hrs</strong>. Después de esa
            hora vuelven a estar disponibles para otras personas.
          </p>
          <button
            type="button"
            disabled
            className="h-14 rounded-2xl bg-(--brand) text-lg font-semibold text-(--brand-contrast) opacity-50"
          >
            Pagar con Mercado Pago
          </button>
          <p className="text-center text-sm text-zinc-500">El pago en línea aún no está habilitado en este sitio.</p>
        </>
      ) : order.status === "paid" ? (
        <p className="rounded-2xl bg-green-50 p-4 text-sm text-green-900">
          Enviamos tus entradas a <strong>{order.buyer_email}</strong>.
        </p>
      ) : (
        <Link
          href={`/e/${order.event.slug}`}
          className="flex h-14 items-center justify-center rounded-2xl bg-(--brand) text-lg font-semibold text-(--brand-contrast)"
        >
          Volver al evento
        </Link>
      )}
    </section>
  );
}
