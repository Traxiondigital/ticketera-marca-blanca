import "server-only";
import { connection } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Lecturas del sitio público de una productora. Se hacen como visitante anónimo:
 * la base de datos solo entrega eventos publicados de productoras activas.
 * No se guardan en caché porque el stock y los precios cambian con cada venta.
 */

export type OfferItem = {
  sellable_id: string;
  kind: "ticket" | "table";
  name: string;
  description: string;
  units_per_purchase: number;
  regular_price: number;
  unit_price: number;
  tier_name: string | null;
  /** Cuánto puede comprar una persona ahora; 0 = agotado. */
  max_quantity: number;
};

export type EventOffer = {
  sales_open: boolean;
  /** Comisión que paga el comprador como cargo por servicio; 0 si la absorbe la productora. */
  service_fee_bps: number;
  iva_bps: number;
  items: OfferItem[];
};

export type OrderSummary = {
  order_id: string;
  status: "pending" | "paid" | "expired" | "cancelled" | "refunded" | "partially_refunded";
  buyer_name: string;
  buyer_email: string;
  subtotal: number;
  service_fee: number;
  total: number;
  expires_at: string | null;
  tenant_id: string;
  event: { title: string; slug: string; starts_at: string; venue_name: string };
  items: { name: string; kind: string; quantity: number; unit_price: number; units_per_purchase: number; line_total: number }[];
};

const EVENT_COLUMNS = "id, slug, title, description, venue_name, venue_address, starts_at, ends_at, flyer_path";

/** Eventos publicados de una productora que aún no terminan, del más próximo al más lejano. */
export async function listUpcomingEvents(tenantId: string) {
  await connection();
  const supabase = createPublicClient();
  // Margen de 12 horas para que un evento en curso siga apareciendo.
  const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("status", "published")
    .gte("starts_at", since)
    .order("starts_at");
  if (error) throw new Error(`No se pudieron cargar los eventos: ${error.message}`);
  return data;
}

export async function getPublicEvent(tenantId: string, slug: string) {
  await connection();
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar el evento: ${error.message}`);
  return data;
}

export async function getEventOffer(eventId: string): Promise<EventOffer | null> {
  await connection();
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("get_event_offer", { p_event_id: eventId });
  if (error) throw new Error(`No se pudo cargar la oferta: ${error.message}`);
  return (data as EventOffer | null) ?? null;
}

export async function getOrderSummary(orderId: string): Promise<OrderSummary | null> {
  await connection();
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("get_order_summary", { p_order_id: orderId });
  if (error) throw new Error(`No se pudo cargar la orden: ${error.message}`);
  return (data as OrderSummary | null) ?? null;
}
