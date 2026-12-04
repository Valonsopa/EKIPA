/**
 * Dates and times for the pilot cities (Tirana, Prishtina, Skopje all use Central European Time). Every date and
 * time on screen goes through Intl in 24-hour form (spec 3.4); day boundaries ("today", "tonight") are computed
 * in the app time zone, not the device's.
 */
import { getCopy, type Locale } from "@ekipa/i18n";

export const APP_TIME_ZONE = "Europe/Skopje";

const LOCALE_TAGS: Record<Locale, string> = { sq: "sq-AL", mk: "mk-MK", en: "en-GB" };

export function localeTag(locale: Locale): string {
  return LOCALE_TAGS[locale];
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let value = formatters.get(key);
  if (!value) {
    try {
      value = new Intl.DateTimeFormat(localeTag(locale), { ...options, timeZone: APP_TIME_ZONE });
    } catch {
      // Engines without time-zone data fall back to the device zone (same zone for pilot users).
      value = new Intl.DateTimeFormat(localeTag(locale), options);
    }
    formatters.set(key, value);
  }
  return value;
}

export type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number };

/** Calendar fields of an instant in the app time zone. */
export function zonedParts(date: Date): ZonedParts {
  const parts = formatter("en", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") % 24, minute: get("minute") };
}

/** The instant of a wall-clock time in the app time zone. */
export function zonedTime(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let i = 0; i < 3; i += 1) {
    const p = zonedParts(new Date(guess));
    const seen = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const diff = target - seen;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

/** A calendar day in the app time zone, as "YYYY-MM-DD". */
export type DayKey = string;

export function dayKey(date: Date): DayKey {
  const p = zonedParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function splitKey(key: DayKey): [number, number, number] {
  const [y, m, d] = key.split("-").map(Number);
  return [y, m, d];
}

export function addDays(key: DayKey, days: number): DayKey {
  const [y, m, d] = splitKey(key);
  const value = new Date(Date.UTC(y, m - 1, d + days));
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

/** Wall-clock time on a day in the app time zone. */
export function atTime(key: DayKey, hour: number, minute: number): Date {
  const [y, m, d] = splitKey(key);
  return zonedTime(y, m, d, hour, minute);
}

/** "19:00". */
export function formatTime(locale: Locale, value: string | Date): string {
  return formatter(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));
}

/** "Sat 6 Dec" style short date (locale order and names from Intl). */
export function formatShortDate(locale: Locale, value: string | Date): string {
  return formatter(locale, { weekday: "short", day: "numeric", month: "short" }).format(new Date(value));
}

/** "Saturday, 6 December". */
export function formatLongDate(locale: Locale, value: string | Date): string {
  return formatter(locale, { weekday: "long", day: "numeric", month: "long" }).format(new Date(value));
}

/** "6 Dec, 19:00". */
export function formatDateTime(locale: Locale, value: string | Date): string {
  return `${formatter(locale, { day: "numeric", month: "short" }).format(new Date(value))}, ${formatTime(locale, value)}`;
}

/** "Today", "Tomorrow" or the short date. */
export function dayLabel(locale: Locale, value: string | Date, now: Date = new Date()): string {
  const key = dayKey(new Date(value));
  const today = dayKey(now);
  const ui = getCopy(locale).ui;
  if (key === today) return ui.today;
  if (key === addDays(today, 1)) return ui.tomorrow;
  return formatShortDate(locale, value);
}

export function isToday(value: string | Date, now: Date = new Date()): boolean {
  return dayKey(new Date(value)) === dayKey(now);
}

/** "Tonight": from now until 04:00 the next morning (late games still count as tonight). */
export function tonightRange(now: Date = new Date()): { from: Date; to: Date } {
  const today = dayKey(now);
  const p = zonedParts(now);
  const endDay = p.hour < 4 ? today : addDays(today, 1);
  return { from: now, to: atTime(endDay, 4, 0) };
}

/** Minutes, formatted as a number in the locale ("90"). */
export function formatNumber(locale: Locale, value: number): string {
  return new Intl.NumberFormat(localeTag(locale)).format(value);
}

/** "6 Dec 2027, 19:00" (dates that may be far away: suspensions, deletion). */
export function formatFullDateTime(locale: Locale, value: string | Date): string {
  return formatter(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    new Date(value),
  );
}
