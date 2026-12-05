import type { Locale } from "@ekipa/i18n";

/**
 * Dates and numbers for the admin site: Intl with the user's language and a 24-hour clock. Times are shown in
 * UTC, because the console's column and field labels say "(UTC)" and audit entries must read the same for
 * every staff member; the zone is fixed rather than the machine's, so the server and the browser render the
 * same text (no hydration mismatch).
 */

export const ADMIN_TIME_ZONE = "UTC";

const LOCALE_TAGS: Record<Locale, string> = { sq: "sq-AL", mk: "mk-MK", en: "en-GB" };

export function localeTag(locale: Locale): string {
  return LOCALE_TAGS[locale];
}

/** "9 dhj 2026, 21:00", "9 дек. 2026, 21:00", "9 Dec 2026, 21:00"; an em dash when there is no valid date. */
export function formatTime(value: string | null | undefined, locale: Locale): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const tag = localeTag(locale);
  const day = new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", year: "numeric", timeZone: ADMIN_TIME_ZONE }).format(date);
  const time = new Intl.DateTimeFormat(tag, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ADMIN_TIME_ZONE }).format(date);
  return `${day}, ${time}`;
}

/** A whole number with the language's digit grouping. */
export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(localeTag(locale)).format(value);
}
