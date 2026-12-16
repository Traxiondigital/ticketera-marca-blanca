import { ActionForm } from "@/components/action-form";
import { ui } from "@/components/ui";
import { formatClp } from "@/lib/clp";
import { formatEventDate } from "@/lib/datetime";
import { createSessionClient } from "@/lib/supabase/server";
import { createPriceTier, createSellable, deletePriceTier, deleteSellable, updateSellable } from "./sellable-actions";

type Kind = "ticket" | "table";

type SellableValues = {
  name: string;
  description: string;
  price: number;
  stock: number;
  units_per_purchase: number;
  max_per_order: number;
  is_active: boolean;
};

function SellableFields({ kind, sellable }: { kind: Kind; sellable?: SellableValues }) {
  const table = kind === "table";
  return (
    <>
      <label className={ui.label}>
        Nombre
        <input
          name="name"
          required
          maxLength={80}
          defaultValue={sellable?.name}
          placeholder={table ? "Mesa VIP" : "General"}
          className={ui.input}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={ui.label}>
          {table ? "Precio de la mesa completa (CLP)" : "Precio normal (CLP)"}
          <input name="price" inputMode="numeric" required defaultValue={sellable?.price} placeholder="15000" className={ui.input} />
        </label>
        <label className={ui.label}>
          {table ? "Mesas disponibles" : "Entradas disponibles"}
          <input name="stock" inputMode="numeric" required defaultValue={sellable?.stock} placeholder={table ? "10" : "500"} className={ui.input} />
        </label>
        {table ? (
          <label className={ui.label}>
            Personas por mesa
            <input
              name="unitsPerPurchase"
              inputMode="numeric"
              required
              defaultValue={sellable?.units_per_purchase}
              placeholder="8"
              className={ui.input}
            />
          </label>
        ) : null}
        <label className={ui.label}>
          Máximo por compra
          <input name="maxPerOrder" inputMode="numeric" required defaultValue={sellable?.max_per_order ?? (table ? 2 : 10)} className={ui.input} />
        </label>
      </div>
      <label className={ui.label}>
        Descripción (opcional)
        <input
          name="description"
          maxLength={500}
          defaultValue={sellable?.description}
          placeholder={table ? "Incluye 2 botellas y acceso preferente" : "Acceso general hasta las 01:00"}
          className={ui.input}
        />
      </label>
      {sellable ? (
        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input name="isActive" type="checkbox" defaultChecked={sellable.is_active} className="size-4" />
          A la venta (desmarca para ocultarlo sin eliminarlo)
        </label>
      ) : null}
    </>
  );
}

const summaryClass = "cursor-pointer text-sm font-medium text-zinc-700 underline-offset-4 hover:underline";

export async function SellablesSection({
  slug,
  tenantId,
  eventId,
  canEdit,
}: {
  slug: string;
  tenantId: string;
  eventId: string;
  canEdit: boolean;
}) {
  const supabase = await createSessionClient();
  const { data: sellables } = await supabase
    .from("sellables")
    .select(
      "id, kind, name, description, price, stock, units_per_purchase, max_per_order, is_active, price_tiers (id, name, price, starts_at, ends_at, quota, sort_order)",
    )
    .eq("event_id", eventId)
    .eq("tenant_id", tenantId)
    .order("sort_order")
    .order("sort_order", { referencedTable: "price_tiers" });

  return (
    <section className={`${ui.card} flex flex-col gap-5`}>
      <div className="flex flex-col gap-1">
        <h2 className={ui.h2}>Entradas y mesas</h2>
        <p className={ui.muted}>
          Cada tipo tiene un precio normal. Si agregas etapas de preventa, se cobra la primera etapa vigente que aún
          tenga cupo; cuando se acaban, vuelve el precio normal.
        </p>
      </div>

      {sellables && sellables.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {sellables.map((sellable) => {
            const kind = sellable.kind as Kind;
            const table = kind === "table";
            return (
              <li key={sellable.id} className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-900">
                      {sellable.name}
                      <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">
                        {table ? `Mesa · ${sellable.units_per_purchase} personas` : "Entrada"}
                      </span>
                      {!sellable.is_active ? (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Oculto</span>
                      ) : null}
                    </p>
                    <p className={ui.muted}>
                      {formatClp(sellable.price)} · {sellable.stock} {table ? "mesas" : "entradas"} · máx. {sellable.max_per_order} por
                      compra
                    </p>
                    {sellable.description ? <p className={ui.muted}>{sellable.description}</p> : null}
                  </div>
                </div>

                {sellable.price_tiers.length > 0 ? (
                  <ul className="flex flex-col gap-2 border-l-2 border-zinc-200 pl-3">
                    {sellable.price_tiers.map((tier, index) => (
                      <li key={tier.id} className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm text-zinc-700">
                          <span className="font-medium text-zinc-900">
                            {index + 1}. {tier.name}
                          </span>{" "}
                          · {formatClp(tier.price)}
                          {tier.quota ? ` · cupo ${tier.quota}` : ""}
                          {tier.starts_at ? ` · desde ${formatEventDate(tier.starts_at)}` : ""}
                          {tier.ends_at ? ` · hasta ${formatEventDate(tier.ends_at)}` : ""}
                        </p>
                        {canEdit ? (
                          <ActionForm
                            action={deletePriceTier.bind(null, slug, eventId, tier.id)}
                            submitLabel="Quitar etapa"
                            variant="secondary"
                            className="flex items-center gap-2"
                          />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {canEdit ? (
                  <div className="flex flex-col gap-2">
                    <details>
                      <summary className={summaryClass}>Agregar etapa de preventa</summary>
                      <div className="pt-3">
                        <ActionForm action={createPriceTier.bind(null, slug, eventId, sellable.id)} submitLabel="Agregar etapa" variant="secondary">
                          <div className="grid gap-4 sm:grid-cols-2">
                            <label className={ui.label}>
                              Nombre
                              <input name="name" required maxLength={60} placeholder="Preventa 1" className={ui.input} />
                            </label>
                            <label className={ui.label}>
                              Precio (CLP)
                              <input name="price" inputMode="numeric" required placeholder="10000" className={ui.input} />
                            </label>
                            <label className={ui.label}>
                              Cupo (opcional)
                              <input name="quota" inputMode="numeric" placeholder="100" className={ui.input} />
                            </label>
                            <label className={ui.label}>
                              Desde (opcional, hora de Chile)
                              <input name="startsAt" type="datetime-local" className={ui.input} />
                            </label>
                            <label className={ui.label}>
                              Hasta (opcional, hora de Chile)
                              <input name="endsAt" type="datetime-local" className={ui.input} />
                            </label>
                          </div>
                          <p className={ui.muted}>La etapa termina cuando se agota el cupo o llega la fecha, lo que pase primero.</p>
                        </ActionForm>
                      </div>
                    </details>
                    <details>
                      <summary className={summaryClass}>Editar {table ? "mesa" : "entrada"}</summary>
                      <div className="flex flex-col gap-4 pt-3">
                        <ActionForm action={updateSellable.bind(null, slug, eventId, sellable.id, kind)} submitLabel="Guardar cambios" variant="secondary">
                          <SellableFields kind={kind} sellable={sellable} />
                        </ActionForm>
                        <ActionForm
                          action={deleteSellable.bind(null, slug, eventId, sellable.id)}
                          submitLabel={table ? "Eliminar mesa" : "Eliminar entrada"}
                          variant="secondary"
                        />
                      </div>
                    </details>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={ui.muted}>Este evento todavía no tiene entradas ni mesas a la venta.</p>
      )}

      {canEdit ? (
        <div className="flex flex-col gap-3 border-t border-zinc-200 pt-4">
          <details>
            <summary className={summaryClass}>Agregar tipo de entrada</summary>
            <div className="pt-3">
              <ActionForm action={createSellable.bind(null, slug, eventId, "ticket")} submitLabel="Agregar entrada">
                <SellableFields kind="ticket" />
              </ActionForm>
            </div>
          </details>
          <details>
            <summary className={summaryClass}>Agregar mesa VIP</summary>
            <div className="pt-3">
              <p className={`${ui.muted} pb-3`}>
                La mesa se vende completa a un solo precio y entrega un código QR por cada persona.
              </p>
              <ActionForm action={createSellable.bind(null, slug, eventId, "table")} submitLabel="Agregar mesa">
                <SellableFields kind="table" />
              </ActionForm>
            </div>
          </details>
        </div>
      ) : null}
    </section>
  );
}
