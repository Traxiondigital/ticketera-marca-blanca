import { assertClp } from "@/lib/clp";

/**
 * Montos de una compra. La base de datos es quien manda (private.platform_fee y
 * reserve_order); esto existe para mostrar el total mientras la persona elige, y debe
 * dar exactamente lo mismo. Los casos de prueba están duplicados a propósito en
 * supabase/tests/04_orders.test.sql.
 */

/** IVA en puntos base (19%). */
export const IVA_BPS = 1900;

/** Comisión con IVA, redondeada al peso (medio peso hacia arriba). */
export function feeWithIva(subtotal: number, feeBps: number, ivaBps: number = IVA_BPS): number {
  assertClp(subtotal);
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10000) {
    throw new RangeError(`Comisión inválida: ${feeBps}`);
  }
  // BigInt: el producto intermedio no cabe en un número común para montos grandes.
  const numerator = BigInt(subtotal) * BigInt(feeBps) * BigInt(10000 + ivaBps);
  return Number((numerator + BigInt(50_000_000)) / BigInt(100_000_000));
}

export type OrderAmounts = {
  subtotal: number;
  /** Cargo por servicio que paga el comprador. */
  serviceFee: number;
  total: number;
};

/**
 * Total que ve el comprador. `serviceFeeBps` viene de la oferta pública: es la comisión
 * cuando la productora la traspasa, y 0 cuando la absorbe.
 */
export function computeOrderAmounts(
  lines: { unitPrice: number; quantity: number }[],
  serviceFeeBps: number,
  ivaBps: number = IVA_BPS,
): OrderAmounts {
  const subtotal = lines.reduce((sum, line) => {
    if (!Number.isInteger(line.quantity) || line.quantity < 0) throw new RangeError("Cantidad inválida");
    return sum + assertClp(line.unitPrice) * line.quantity;
  }, 0);
  const serviceFee = feeWithIva(subtotal, serviceFeeBps, ivaBps);
  return { subtotal, serviceFee, total: subtotal + serviceFee };
}
