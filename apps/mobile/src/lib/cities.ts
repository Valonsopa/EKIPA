/**
 * The pilot cities. The server stores the canonical English name; the app shows the localised one. Profile cities
 * typed in any language or spelling are recognised so Home can use them.
 */
import { getCopy, type Locale } from "@ekipa/i18n";

export type CityId = "tirana" | "prishtina" | "skopje";

export const CITY_IDS: readonly CityId[] = ["tirana", "prishtina", "skopje"];

/** The value sent to the server (city filters, new matches). */
export const CITY_SERVER_NAMES: Record<CityId, string> = { tirana: "Tirana", prishtina: "Prishtina", skopje: "Skopje" };

const ALIASES: Record<string, CityId> = {
  tirana: "tirana",
  tirane: "tirana",
  "tiranë": "tirana",
  "тирана": "tirana",
  prishtina: "prishtina",
  "prishtinë": "prishtina",
  prishtine: "prishtina",
  pristina: "prishtina",
  "priština": "prishtina",
  "приштина": "prishtina",
  skopje: "skopje",
  shkup: "skopje",
  shkupi: "skopje",
  "скопје": "skopje",
};

/** Recognises a free-text city (profile, server) as a pilot city. */
export function cityIdOf(value: string | null | undefined): CityId | null {
  const key = (value ?? "").trim().toLocaleLowerCase();
  return ALIASES[key] ?? null;
}

export function cityName(locale: Locale, id: CityId): string {
  return getCopy(locale).cities[id];
}

/** Localised name for a city coming from the server; unknown cities are shown as given. */
export function displayCity(locale: Locale, value: string | null | undefined): string {
  const id = cityIdOf(value);
  return id ? cityName(locale, id) : (value ?? "").trim();
}

/** Country of each bundled pilot city. The full catalog comes from the server; these work offline. */
export const PILOT_CITY_COUNTRY: Record<CityId, string> = { tirana: "AL", prishtina: "XK", skopje: "MK" };

/** The launch countries, usable before (or without) the catalog request. */
export const PILOT_COUNTRY_CODES: readonly string[] = ["AL", "XK", "MK"];
