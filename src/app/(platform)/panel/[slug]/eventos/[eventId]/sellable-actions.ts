"use server";

import { revalidatePath } from "next/cache";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { requireTenantAccess } from "@/lib/auth";
import { parseClp } from "@/lib/clp";
import { chileInputToDate } from "@/lib/datetime";
import { createSessionClient } from "@/lib/supabase/server";
import { formText } from "@/lib/validation";

// La base de datos aplica los permisos (solo dueño y administrador escriben)
// y garantiza que ítems y etapas no crucen productoras.

type Kind = "ticket" | "table";

function parseCount(value: string, min: number, max: number): number | null {
  if (!/^\d{1,6}$/.test(value)) return null;
  const count = Number(value);
  return count >= min && count <= max ? count : null;
}

function readSellableForm(kind: Kind, formData: FormData) {
  const name = formText(formData, "name");
  const price = parseClp(formText(formData, "price"));
  const stock = parseCount(formText(formData, "stock"), 0, 100000);
  const maxPerOrder = parseCount(formText(formData, "maxPerOrder") || "10", 1, 50);
  const units = kind === "table" ? parseCount(formText(formData, "unitsPerPurchase"), 1, 50) : 1;

  if (!name) return { error: "Ingresa un nombre." };
  if (name.length > 80) return { error: "El nombre no puede superar los 80 caracteres." };
  if (price === null) return { error: "El precio debe ser un monto en pesos, sin decimales." };
  if (stock === null) return { error: kind === "table" ? "Indica cuántas mesas hay." : "Indica cuántas entradas hay." };
  if (units === null) return { error: "Indica cuántas personas entran por mesa (1 a 50)." };
  if (maxPerOrder === null) return { error: "El máximo por compra debe estar entre 1 y 50." };

  return {
    input: {
      name,
      description: formText(formData, "description").slice(0, 500),
      price,
      stock,
      units_per_purchase: units,
      max_per_order: maxPerOrder,
    },
  };
}

function eventPath(slug: string, eventId: string) {
  return `/panel/${slug}/eventos/${eventId}`;
}

export async function createSellable(
  slug: string,
  eventId: string,
  kind: Kind,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const parsed = readSellableForm(kind, formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createSessionClient();
  const { count } = await supabase
    .from("sellables")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("tenant_id", tenant.id);

  const { error } = await supabase
    .from("sellables")
    .insert({ ...parsed.input, kind, tenant_id: tenant.id, event_id: eventId, sort_order: count ?? 0 });
  if (error) return { error: error.code === "23503" ? "Evento no encontrado." : dbErrorMessage(error) };

  revalidatePath(eventPath(slug, eventId));
  return { ok: kind === "table" ? "Mesa agregada." : "Tipo de entrada agregado." };
}

export async function updateSellable(
  slug: string,
  eventId: string,
  sellableId: string,
  kind: Kind,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const parsed = readSellableForm(kind, formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("sellables")
    .update({ ...parsed.input, is_active: formData.get("isActive") === "on" })
    .eq("id", sellableId)
    .eq("tenant_id", tenant.id)
    .eq("kind", kind)
    .select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data || data.length === 0) return { error: "No tienes permiso para editar esto." };

  revalidatePath(eventPath(slug, eventId));
  return { ok: "Cambios guardados." };
}

export async function deleteSellable(slug: string, eventId: string, sellableId: string): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("sellables")
    .delete()
    .eq("id", sellableId)
    .eq("tenant_id", tenant.id)
    .select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data || data.length === 0) return { error: "No tienes permiso para eliminar esto." };

  revalidatePath(eventPath(slug, eventId));
  return {};
}

export async function createPriceTier(
  slug: string,
  eventId: string,
  sellableId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);

  const name = formText(formData, "name");
  const price = parseClp(formText(formData, "price"));
  const startsText = formText(formData, "startsAt");
  const endsText = formText(formData, "endsAt");
  const quotaText = formText(formData, "quota");
  const startsAt = startsText ? chileInputToDate(startsText) : null;
  const endsAt = endsText ? chileInputToDate(endsText) : null;
  const quota = quotaText ? parseCount(quotaText, 1, 100000) : null;

  if (!name) return { error: "Ponle un nombre a la etapa, por ejemplo «Preventa 1»." };
  if (price === null) return { error: "El precio debe ser un monto en pesos, sin decimales." };
  if ((startsText && !startsAt) || (endsText && !endsAt)) return { error: "Revisa las fechas." };
  if (quotaText && quota === null) return { error: "El cupo debe ser un número mayor que cero." };
  if (!endsAt && quota === null) return { error: "Indica hasta cuándo dura la etapa, un cupo, o ambos." };
  if (startsAt && endsAt && endsAt <= startsAt) return { error: "El término debe ser posterior al inicio." };

  const supabase = await createSessionClient();
  const { count } = await supabase
    .from("price_tiers")
    .select("id", { count: "exact", head: true })
    .eq("sellable_id", sellableId)
    .eq("tenant_id", tenant.id);

  const { error } = await supabase.from("price_tiers").insert({
    tenant_id: tenant.id,
    sellable_id: sellableId,
    name: name.slice(0, 60),
    price,
    starts_at: startsAt ? startsAt.toISOString() : null,
    ends_at: endsAt ? endsAt.toISOString() : null,
    quota,
    sort_order: count ?? 0,
  });
  if (error) return { error: error.code === "23503" ? "Ítem no encontrado." : dbErrorMessage(error) };

  revalidatePath(eventPath(slug, eventId));
  return { ok: "Etapa agregada." };
}

export async function deletePriceTier(slug: string, eventId: string, tierId: string): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const supabase = await createSessionClient();
  const { data, error } = await supabase.from("price_tiers").delete().eq("id", tierId).eq("tenant_id", tenant.id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data || data.length === 0) return { error: "No tienes permiso para eliminar esto." };

  revalidatePath(eventPath(slug, eventId));
  return {};
}
