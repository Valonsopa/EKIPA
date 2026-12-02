import { copy, type Locale } from "@ekipa/i18n";

function flattenEntries(value: unknown, prefix = ""): [string, unknown][] {
  if (typeof value !== "object" || value === null) return [[prefix, value]];
  return Object.entries(value).flatMap(([key, child]) =>
    flattenEntries(child, prefix ? `${prefix}.${key}` : key),
  );
}

const LOCALES: Locale[] = ["sq", "mk", "en"];

describe("EKIPA localization", () => {
  it("has the same i18n keys in Albanian, Macedonian and English", () => {
    const keySets = LOCALES.map((locale) => new Set(flattenEntries(copy[locale]).map(([key]) => key)));
    const base = keySets[0];
    for (const keySet of keySets) {
      expect([...base].filter((key) => !keySet.has(key))).toEqual([]);
      expect([...keySet].filter((key) => !base.has(key))).toEqual([]);
    }
  });

  it("has a non-empty text for every key in every language", () => {
    for (const locale of LOCALES) {
      const empty = flattenEntries(copy[locale])
        .filter(([, value]) => typeof value !== "string" || value.trim() === "")
        .map(([key]) => `${locale}.${key}`);
      expect(empty).toEqual([]);
    }
  });

  it("uses the same {placeholders} in every language", () => {
    const placeholders = (text: unknown) =>
      typeof text === "string" ? (text.match(/\{\w+\}/g) ?? []).sort() : [];
    const english = new Map(flattenEntries(copy.en));
    for (const locale of ["sq", "mk"] as Locale[]) {
      for (const [key, value] of flattenEntries(copy[locale])) {
        expect([`${locale}.${key}`, placeholders(value)]).toEqual([
          `${locale}.${key}`,
          placeholders(english.get(key)),
        ]);
      }
    }
  });
});
