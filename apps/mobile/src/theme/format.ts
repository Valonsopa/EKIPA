/**
 * Small formatting helpers the components share: CLDR plural category, {placeholder} filling, spots text and
 * scores (spec 3.3, 3.5, 6.8).
 */
import { copy as allCopy, getCopy, type Locale } from "@ekipa/i18n";

export type PluralCategory = "one" | "other";

/** CLDR "one" rules for our three locales. mk: n%10 = 1 and n%100 ≠ 11. sq and en: n = 1. */
export function pluralCategory(locale: Locale, n: number): PluralCategory {
  if (!Number.isInteger(n)) return "other";
  if (locale === "mk") return n % 10 === 1 && n % 100 !== 11 ? "one" : "other";
  return n === 1 ? "one" : "other";
}

/** Replaces each {name} in a copy string with its value. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match,
  );
}

/**
 * Picks the one/other form of a count message by CLDR category and fills `{n}` (or the name in `key`). The
 * copy holds two strings per counted noun ("{n} spot", "{n} spots"), never a "(s)" suffix.
 */
export function plural(
  locale: Locale,
  n: number,
  forms: { one: string; other: string },
  values: Record<string, string | number> = {},
  key = "n",
): string {
  return fill(pluralCategory(locale, n) === "one" ? forms.one : forms.other, { ...values, [key]: n });
}

/** The locale a copy object belongs to (so `describeError(reason, copy)` can pick plural forms without a second argument). */
export function localeOfCopy(candidate: object): Locale {
  const locales: readonly Locale[] = ["sq", "mk", "en"];
  return locales.find((locale) => allCopy[locale] === candidate) ?? "en";
}

export type SpotsStatus = "open" | "almostFull" | "full";

/** Open = 3+ free, Almost full = 1–2 free, Full = 0 (spec 6.8). */
export function spotsStatus(free: number): SpotsStatus {
  if (free <= 0) return "full";
  if (free <= 2) return "almostFull";
  return "open";
}

export type SpotsText = { free: number; status: SpotsStatus; label: string; accessibilityLabel: string };

export function spotsText(locale: Locale, taken: number, capacity: number): SpotsText {
  const ui = getCopy(locale).ui;
  const free = Math.max(0, capacity - taken);
  const status = spotsStatus(free);
  if (status === "full") {
    return { free, status, label: ui.spotsFull, accessibilityLabel: fill(ui.spotsA11yFull, { total: capacity }) };
  }
  const one = pluralCategory(locale, free) === "one";
  return {
    free,
    status,
    label: fill(one ? ui.spotsOne : ui.spotsOther, { n: free }),
    accessibilityLabel: fill(one ? ui.spotsA11yOne : ui.spotsA11yOther, { n: free, total: capacity }),
  };
}

const THIN_SPACE = " ";
const EN_DASH = "–";

/** "3 – 2" with thin spaces around an en dash (spec 3.3). */
export function formatScore(home: number, away: number): string {
  return `${home}${THIN_SPACE}${EN_DASH}${THIN_SPACE}${away}`;
}

export type Currency = "EUR" | "MKD" | "ALL";

/** The short symbol used in prints: spec 10.3 ("3 €" in Prishtina, "300 den" in Skopje, "400 L" in Tirana). */
const CURRENCY_SYMBOL: Record<Currency, Record<Locale, string>> = {
  EUR: { sq: "€", mk: "€", en: "€" },
  MKD: { sq: "den", mk: "ден", en: "den" },
  ALL: { sq: "L", mk: "L", en: "L" },
};

/** A price with the language's number format and the city's currency: "3 €", "300 den", "400 L", "3,50 €". */
export function formatPrice(locale: Locale, amount: number, currency: Currency): string {
  const tag = ({ sq: "sq-AL", mk: "mk-MK", en: "en-GB" } as const)[locale];
  const whole = Number.isInteger(amount);
  const number = new Intl.NumberFormat(tag, { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
  return `${number} ${CURRENCY_SYMBOL[currency][locale]}`;
}
