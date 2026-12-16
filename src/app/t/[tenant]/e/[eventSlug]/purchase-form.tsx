"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { ActionState } from "@/lib/action-state";
import { formatClp } from "@/lib/clp";
import { computeOrderAmounts } from "@/lib/pricing";
import type { EventOffer } from "@/lib/public-events";

type Props = {
  offer: EventOffer;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
};

const inputClass =
  "h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10";

export function PurchaseForm({ offer, action }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const lines = offer.items.map((item) => ({ unitPrice: item.unit_price, quantity: quantities[item.sellable_id] ?? 0 }));
  const amounts = computeOrderAmounts(lines, offer.service_fee_bps, offer.iva_bps);
  const hasSelection = lines.some((line) => line.quantity > 0);

  function change(id: string, delta: number, max: number) {
    setQuantities((current) => ({ ...current, [id]: Math.min(max, Math.max(0, (current[id] ?? 0) + delta)) }));
  }

  // Envío manual para conservar lo escrito si la reserva falla (ver ActionForm).
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} className="flex flex-col gap-6">
      <ul className="flex flex-col gap-3">
        {offer.items.map((item) => {
          const quantity = quantities[item.sellable_id] ?? 0;
          const soldOut = item.max_quantity === 0;
          return (
            <li key={item.sellable_id} className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="min-w-0">
                <p className="font-semibold text-zinc-900">{item.name}</p>
                <p className="text-sm text-zinc-700">
                  {formatClp(item.unit_price)}
                  {item.tier_name && item.unit_price < item.regular_price ? (
                    <>
                      {" "}
                      <span className="text-zinc-400 line-through">{formatClp(item.regular_price)}</span>{" "}
                      <span className="font-medium text-green-700">{item.tier_name}</span>
                    </>
                  ) : null}
                </p>
                {item.kind === "table" ? (
                  <p className="text-sm text-zinc-500">Mesa completa para {item.units_per_purchase} personas</p>
                ) : null}
                {item.description ? <p className="text-sm text-zinc-500">{item.description}</p> : null}
              </div>
              {soldOut ? (
                <span className="shrink-0 rounded-full bg-zinc-100 px-3 py-1 text-sm font-medium text-zinc-500">Agotado</span>
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => change(item.sellable_id, -1, item.max_quantity)}
                    disabled={quantity === 0}
                    aria-label={`Quitar una de ${item.name}`}
                    className="size-11 rounded-full border border-zinc-300 text-xl font-medium text-zinc-900 disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-lg font-semibold tabular-nums" aria-live="polite">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => change(item.sellable_id, 1, item.max_quantity)}
                    disabled={quantity >= item.max_quantity}
                    aria-label={`Agregar una de ${item.name}`}
                    className="size-11 rounded-full border border-zinc-300 text-xl font-medium text-zinc-900 disabled:opacity-30"
                  >
                    +
                  </button>
                  <input type="hidden" name={`qty:${item.sellable_id}`} value={quantity} />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {hasSelection ? (
        <>
          <dl className="flex flex-col gap-1 rounded-2xl bg-zinc-100 p-4 text-sm text-zinc-700">
            <div className="flex justify-between">
              <dt>Entradas</dt>
              <dd className="tabular-nums">{formatClp(amounts.subtotal)}</dd>
            </div>
            {amounts.serviceFee > 0 ? (
              <div className="flex justify-between">
                <dt>Cargo por servicio</dt>
                <dd className="tabular-nums">{formatClp(amounts.serviceFee)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between pt-1 text-base font-semibold text-zinc-900">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatClp(amounts.total)}</dd>
            </div>
          </dl>
          <input type="hidden" name="expectedTotal" value={amounts.total} />

          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-zinc-900">Tus datos</h2>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700">
              Nombre y apellido
              <input name="buyerName" required minLength={2} maxLength={120} autoComplete="name" className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700">
              Correo
              <input name="buyerEmail" type="email" inputMode="email" required autoComplete="email" placeholder="tu@correo.cl" className={inputClass} />
              <span className="font-normal text-zinc-500">Aquí te enviaremos tus entradas. Revisa que esté bien escrito.</span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700">
              Teléfono
              <input name="buyerPhone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="+56 9 1234 5678" className={inputClass} />
            </label>
          </div>

          <button
            type="submit"
            disabled={pending}
            className="h-14 rounded-2xl bg-(--brand) text-lg font-semibold text-(--brand-contrast) transition-opacity disabled:opacity-60"
          >
            {pending ? "Reservando…" : `Continuar · ${formatClp(amounts.total)}`}
          </button>
        </>
      ) : null}

      <p aria-live="polite" className="text-sm text-red-600 empty:hidden">
        {state.error}
      </p>
    </form>
  );
}
