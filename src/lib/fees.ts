/**
 * La comisión de la plataforma se guarda en puntos base (400 = 4%), sin IVA.
 * Aquí solo se convierte entre lo que escribe una persona y lo que se guarda.
 */

/** Convierte "4", "3,5" o "3.75" en puntos base. Devuelve null si no es un porcentaje válido (0 a 100, máx. 2 decimales). */
export function parsePercentToBps(value: string): number | null {
  const normalized = value.trim().replace("%", "").trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) return null;

  const [whole, decimals = ""] = normalized.split(".");
  const bps = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  return bps <= 10000 ? bps : null;
}

/** Muestra puntos base como porcentaje chileno: 400 → "4%", 350 → "3,5%". */
export function formatBps(bps: number): string {
  const whole = Math.trunc(bps / 100);
  const decimals = String(bps % 100).padStart(2, "0").replace(/0+$/, "");
  return decimals ? `${whole},${decimals}%` : `${whole}%`;
}
