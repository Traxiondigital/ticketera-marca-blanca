import { CURRENCY, LOCALE } from "@/config/locale";

/**
 * Los montos se manejan siempre como enteros en pesos chilenos (CLP no tiene decimales).
 * Esta función corta cualquier monto inválido antes de que llegue a una orden o a Mercado Pago.
 */
export function assertClp(amount: number): number {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError(`Monto CLP inválido: ${amount}`);
  }
  return amount;
}

const formatter = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: CURRENCY,
  maximumFractionDigits: 0,
});

/** Formatea un monto entero en CLP para mostrarlo, por ejemplo `$15.000`. */
export function formatClp(amount: number): string {
  return formatter.format(assertClp(amount));
}
