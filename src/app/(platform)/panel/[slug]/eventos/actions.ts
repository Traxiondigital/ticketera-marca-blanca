"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { requireTenantAccess } from "@/lib/auth";
import { chileInputToDate } from "@/lib/datetime";
import { FLYER_BUCKET, FLYER_MAX_BYTES, FLYER_TYPES } from "@/lib/flyers";
import { slugify } from "@/lib/slug";
import { createSessionClient } from "@/lib/supabase/server";
import { formText } from "@/lib/validation";

// La base de datos aplica los permisos (solo dueño y administrador escriben).
// Aquí se valida la forma de los datos y se traducen los errores.

type EventInput = {
  title: string;
  description: string;
  venue_name: string;
  venue_address: string;
  starts_at: string;
  ends_at: string | null;
};

function readEventForm(formData: FormData): { input: EventInput } | { error: string } {
  const title = formText(formData, "title");
  const startsAt = chileInputToDate(formText(formData, "startsAt"));
  const endsAtText = formText(formData, "endsAt");
  const endsAt = endsAtText ? chileInputToDate(endsAtText) : null;

  if (!title) return { error: "Ingresa el nombre del evento." };
  if (title.length > 120) return { error: "El nombre no puede superar los 120 caracteres." };
  if (!startsAt) return { error: "Ingresa la fecha y hora de inicio." };
  if (endsAtText && !endsAt) return { error: "La fecha de término no es válida." };
  if (endsAt && endsAt <= startsAt) return { error: "El término debe ser posterior al inicio." };

  return {
    input: {
      title,
      description: formText(formData, "description").slice(0, 5000),
      venue_name: formText(formData, "venueName").slice(0, 120),
      venue_address: formText(formData, "venueAddress").slice(0, 200),
      starts_at: startsAt.toISOString(),
      ends_at: endsAt ? endsAt.toISOString() : null,
    },
  };
}

export async function createEvent(slug: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const parsed = readEventForm(formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createSessionClient();
  const baseSlug = slugify(parsed.input.title);

  // Si el slug ya existe en la productora, se prueba con un sufijo numérico.
  for (let attempt = 1; attempt <= 20; attempt++) {
    const eventSlug = attempt === 1 ? baseSlug : `${baseSlug}-${attempt}`;
    const { data, error } = await supabase
      .from("events")
      .insert({ ...parsed.input, tenant_id: tenant.id, slug: eventSlug })
      .select("id")
      .single();

    if (!error) {
      revalidatePath(`/panel/${slug}/eventos`);
      redirect(`/panel/${slug}/eventos/${data.id}`);
    }
    if (error.code !== "23505") return { error: dbErrorMessage(error) };
  }
  return { error: "Ya hay demasiados eventos con ese nombre. Usa un nombre distinto." };
}

export async function updateEvent(
  slug: string,
  eventId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const parsed = readEventForm(formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("events")
    .update(parsed.input)
    .eq("id", eventId)
    .eq("tenant_id", tenant.id)
    .select("id");

  if (error) return { error: dbErrorMessage(error) };
  if (!data || data.length === 0) return { error: "No tienes permiso para editar este evento." };

  revalidatePath(`/panel/${slug}/eventos`);
  revalidatePath(`/panel/${slug}/eventos/${eventId}`);
  return { ok: "Cambios guardados." };
}

export async function uploadFlyer(
  slug: string,
  eventId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const file = formData.get("flyer");

  if (!(file instanceof File) || file.size === 0) return { error: "Elige una imagen." };
  const extension = FLYER_TYPES[file.type];
  if (!extension) return { error: "El flyer debe ser una imagen JPG, PNG o WebP." };
  if (file.size > FLYER_MAX_BYTES) return { error: "El flyer no puede pesar más de 4 MB." };

  const supabase = await createSessionClient();
  const { data: event } = await supabase
    .from("events")
    .select("flyer_path")
    .eq("id", eventId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  if (!event) return { error: "Evento no encontrado." };

  const path = `${tenant.id}/${eventId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from(FLYER_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (uploadError) return { error: "No se pudo subir el flyer. Revisa que tengas permiso para editar el evento." };

  const { data: updated, error } = await supabase
    .from("events")
    .update({ flyer_path: path })
    .eq("id", eventId)
    .eq("tenant_id", tenant.id)
    .select("id");
  if (error || !updated || updated.length === 0) {
    await supabase.storage.from(FLYER_BUCKET).remove([path]);
    return { error: error ? dbErrorMessage(error) : "No tienes permiso para editar este evento." };
  }

  if (event.flyer_path) await supabase.storage.from(FLYER_BUCKET).remove([event.flyer_path]);

  revalidatePath(`/panel/${slug}/eventos/${eventId}`);
  return { ok: "Flyer actualizado." };
}

export async function setEventStatus(
  slug: string,
  eventId: string,
  status: "draft" | "published",
): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const supabase = await createSessionClient();

  const { data, error } = await supabase
    .from("events")
    .update({ status })
    .eq("id", eventId)
    .eq("tenant_id", tenant.id)
    .neq("status", "cancelled")
    .select("id");

  if (error) return { error: dbErrorMessage(error) };
  if (!data || data.length === 0) return { error: "No tienes permiso para cambiar este evento." };

  revalidatePath(`/panel/${slug}/eventos`);
  revalidatePath(`/panel/${slug}/eventos/${eventId}`);
  return { ok: status === "published" ? "Evento publicado." : "El evento volvió a borrador." };
}

export async function deleteEvent(slug: string, eventId: string): Promise<ActionState> {
  const { tenant } = await requireTenantAccess(slug);
  const supabase = await createSessionClient();

  const { data: event } = await supabase
    .from("events")
    .select("flyer_path")
    .eq("id", eventId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  const { data, error } = await supabase.from("events").delete().eq("id", eventId).eq("tenant_id", tenant.id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data || data.length === 0) return { error: "Solo se pueden eliminar eventos en borrador." };

  if (event?.flyer_path) await supabase.storage.from(FLYER_BUCKET).remove([event.flyer_path]);

  revalidatePath(`/panel/${slug}/eventos`);
  redirect(`/panel/${slug}/eventos`);
}
