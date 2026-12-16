"use server";

import { redirect } from "next/navigation";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { createPublicClient } from "@/lib/supabase/public";
import { formText } from "@/lib/validation";

/**
 * Crea la reserva. Todas las validaciones de negocio (stock, precios, máximos, datos
 * del comprador) las hace la base de datos en reserve_order; aquí solo se arma la petición.
 */
export async function reserveOrder(eventId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  const items: { sellable_id: string; quantity: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("qty:") || typeof value !== "string") continue;
    const quantity = Number(value);
    if (Number.isInteger(quantity) && quantity > 0) items.push({ sellable_id: key.slice(4), quantity });
  }
  if (items.length === 0) return { error: "Elige al menos una entrada." };

  const expectedTotal = Number(formText(formData, "expectedTotal"));

  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("reserve_order", {
    p_event_id: eventId,
    p_items: items,
    p_buyer_name: formText(formData, "buyerName"),
    p_buyer_email: formText(formData, "buyerEmail"),
    p_buyer_phone: formText(formData, "buyerPhone"),
    p_expected_total: Number.isInteger(expectedTotal) && expectedTotal > 0 ? expectedTotal : undefined,
  });
  if (error) return { error: dbErrorMessage(error) };

  const orderId = (data as { order_id: string }).order_id;
  redirect(`/orden/${orderId}`);
}
