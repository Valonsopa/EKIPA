import type { Locale } from "@ekipa/i18n";

export const LOCALES: readonly Locale[] = ["sq", "mk", "en"];
export const LOCALE_STORAGE_KEY = "ekipa.locale";

export function isLocale(value: unknown): value is Locale {
  return value === "sq" || value === "mk" || value === "en";
}

/** Maps a BCP 47 tag such as "mk-MK" to a supported app language; anything else is English. */
export function localeFromTag(tag: string | undefined): Locale {
  const language = (tag ?? "").toLowerCase().split(/[-_]/)[0];
  return isLocale(language) ? language : "en";
}

export function getDeviceLocale(): Locale {
  try {
    return localeFromTag(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return "en";
  }
}
