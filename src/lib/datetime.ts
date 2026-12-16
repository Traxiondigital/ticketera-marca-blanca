import { LOCALE, TIME_ZONE } from "@/config/locale";

/**
 * Fechas: se guardan en UTC y se muestran y reciben en hora de Chile (America/Santiago),
 * sin importar dónde esté el servidor o el navegador.
 */

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Partes de una fecha vista en la zona horaria de Chile. */
function zonedParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

/**
 * Convierte el valor de un <input type="datetime-local"> (hora de Chile) en un instante UTC.
 * Devuelve null si el texto no es válido o si esa hora no existe (salto del cambio de hora).
 */
export function chileInputToDate(value: string): Date | null {
  const match = LOCAL_INPUT.exec(value.trim());
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  if (Number.isNaN(wanted)) return null;

  // Se parte suponiendo UTC y se corrige con el desfase real de Chile en ese instante.
  let guess = wanted;
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(new Date(guess));
    const seen = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    if (seen === wanted) {
      // Descarta fechas imposibles como el mes 13, que Date.UTC habría desbordado en silencio.
      const exact = p.year === year && p.month === month && p.day === day && p.hour === hour && p.minute === minute;
      return exact ? new Date(guess) : null;
    }
    guess += wanted - seen;
  }
  return null;
}

/** Instante UTC → valor para <input type="datetime-local"> en hora de Chile. */
export function dateToChileInput(value: string | Date): string {
  const p = zonedParts(new Date(value));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

const eventDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Fecha de un evento para mostrar, en hora de Chile. Ej.: "sáb, 31 dic 2026, 23:00". */
export function formatEventDate(value: string | Date): string {
  return eventDateFormatter.format(new Date(value));
}

const longDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Fecha larga para el público, en hora de Chile. Ej.: "sábado, 30 de enero de 2027". */
export function formatLongDate(value: string | Date): string {
  return longDateFormatter.format(new Date(value));
}

/** Hora en Chile. Ej.: "23:00". */
export function formatTime(value: string | Date): string {
  return timeFormatter.format(new Date(value));
}
