import { adminModerationCopy, adminOperationsCopy, copy, type Locale } from "@ekipa/i18n";

function flattenEntries(value: unknown, prefix = ""): [string, unknown][] {
  if (typeof value !== "object" || value === null) return [[prefix, value]];
  return Object.entries(value).flatMap(([key, child]) =>
    flattenEntries(child, prefix ? `${prefix}.${key}` : key),
  );
}

const LOCALES: Locale[] = ["sq", "mk", "en"];

/** Every copy set the apps read: phone app and shared strings, admin moderation, admin operations. */
const COPY_SETS: ReadonlyArray<{ name: string; set: Record<Locale, unknown> }> = [
  { name: "app", set: copy },
  { name: "adminModeration", set: adminModerationCopy },
  { name: "adminOperations", set: adminOperationsCopy },
];

/**
 * Keys that may read the same in two languages (or stay in Latin script in Macedonian): brand and product
 * names, loan words that are the real word in that language, language names in their own language, and example
 * values for inputs. Each entry needs a reason. Anything else that is identical to English (sq) or has no
 * Cyrillic (mk) is an untranslated string and fails the test.
 */
export const NEUTRAL_KEYS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(^|\.)nav\.languageEndonyms\.\w+$|(^|\.)shell\.localeNames\.\w+$/, "A language is always named in its own language."],
  [/(^|\.)faceitElo$/, "Elo is the name of the FACEIT rating."],
  [/(^|\.)esportsUi\.steamTitle$|(^|\.)steamTitle$/, "Steam is a product name."],
  [/(^|\.)auth\.provider(Apple|Google|Steam)$/, "Apple, Google and Steam are product names."],
  [/(^|\.)idLabel$/, "ID is the same abbreviation in every language."],
  [/(^|\.)activityNames\.(padel|counter-strike-2)$/, "Sport and game names that are used as they are."],
  [/(^|\.)shell\.product$/, "\"Admin\" is the same word in all three languages."],
  [/(^|\.)shell\.environments\.staging$/, "Staging is the engineering term for the environment."],
  [/(^|\.)roleNames\.MODERATOR$/, "Moderator is the same word in sq and en."],
  [/(^|\.)(reportReasons|reason)\.SPAM$/, "Spam is the word used in sq and en."],
  [/(^|\.)(email|auth\.emailLabel)$/, "Email is used as written in Albanian."],
  [/(^|\.)nav\.esports$/, "Esports is the name of the section in sq and en."],
  [/(^|\.)auth\.(usernamePlaceholder|displayNamePlaceholder|emailPlaceholder)$/, "Example input values (handles and addresses are Latin)."],
  [/(^|\.)matchUi\.durationMinutes$/, "\"min\" is the same unit abbreviation in sq and en."],
  [/(^|\.)teamsUi\.namePlaceholder$/, "Example team name (a proper noun)."],
];

function neutralReason(key: string): string | undefined {
  return NEUTRAL_KEYS.find(([pattern]) => pattern.test(key))?.[1];
}

/** The words of a string once placeholders, numbers and punctuation are removed. */
function lettersOf(text: string): string {
  return text.replace(/\{\w+\}/g, "").replace(/[^\p{L}]/gu, "");
}

describe("EKIPA localization", () => {
  it("has the same i18n keys in Albanian, Macedonian and English", () => {
    for (const { name, set } of COPY_SETS) {
      const keySets = LOCALES.map((locale) => new Set(flattenEntries(set[locale]).map(([key]) => key)));
      const base = keySets[2];
      for (const keySet of keySets) {
        expect([name, [...base].filter((key) => !keySet.has(key))]).toEqual([name, []]);
        expect([name, [...keySet].filter((key) => !base.has(key))]).toEqual([name, []]);
      }
    }
  });

  it("has a non-empty text for every key in every language", () => {
    for (const { name, set } of COPY_SETS) {
      for (const locale of LOCALES) {
        const empty = flattenEntries(set[locale])
          .filter(([, value]) => typeof value !== "string" || value.trim() === "")
          .map(([key]) => `${name}.${locale}.${key}`);
        expect(empty).toEqual([]);
      }
    }
  });

  it("uses the same {placeholders} in every language", () => {
    const placeholders = (text: unknown) =>
      typeof text === "string" ? (text.match(/\{\w+\}/g) ?? []).sort() : [];
    for (const { name, set } of COPY_SETS) {
      const english = new Map(flattenEntries(set.en));
      for (const locale of ["sq", "mk"] as Locale[]) {
        for (const [key, value] of flattenEntries(set[locale])) {
          expect([`${name}.${locale}.${key}`, placeholders(value)]).toEqual([
            `${name}.${locale}.${key}`,
            placeholders(english.get(key)),
          ]);
        }
      }
    }
  });

  it("has no untranslated Albanian: no string that equals the English one, and none in Cyrillic", () => {
    const failures: string[] = [];
    for (const { name, set } of COPY_SETS) {
      const english = new Map(flattenEntries(set.en));
      for (const [key, value] of flattenEntries(set.sq)) {
        if (typeof value !== "string" || neutralReason(key)) continue;
        if (lettersOf(value) !== "" && value === english.get(key)) failures.push(`${name}.sq.${key} equals English: ${value}`);
        if (/[Ѐ-ӿ]/.test(value)) failures.push(`${name}.sq.${key} contains Cyrillic: ${value}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("has no untranslated Macedonian: every string with words is Cyrillic and differs from Albanian and English", () => {
    const failures: string[] = [];
    for (const { name, set } of COPY_SETS) {
      const english = new Map(flattenEntries(set.en));
      const albanian = new Map(flattenEntries(set.sq));
      for (const [key, value] of flattenEntries(set.mk)) {
        if (typeof value !== "string" || neutralReason(key) || lettersOf(value) === "") continue;
        if (!/[Ѐ-ӿ]/.test(value)) failures.push(`${name}.mk.${key} has no Cyrillic: ${value}`);
        if (value === english.get(key)) failures.push(`${name}.mk.${key} equals English: ${value}`);
        if (value === albanian.get(key)) failures.push(`${name}.mk.${key} equals Albanian: ${value}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("keeps the neutral list short and explained, and every entry matches a real key", () => {
    expect(NEUTRAL_KEYS.length).toBeLessThanOrEqual(20);
    const keys = COPY_SETS.flatMap(({ set }) => flattenEntries(set.en).map(([key]) => key));
    for (const [pattern, reason] of NEUTRAL_KEYS) {
      expect(reason.length).toBeGreaterThan(10);
      expect([String(pattern), keys.some((key) => pattern.test(key))]).toEqual([String(pattern), true]);
    }
  });

  it("has no placeholder text, stray whitespace or \"(s)\" plural hacks", () => {
    const failures: string[] = [];
    for (const { name, set } of COPY_SETS) {
      for (const locale of LOCALES) {
        for (const [key, value] of flattenEntries(set[locale])) {
          if (typeof value !== "string") continue;
          const where = `${name}.${locale}.${key}`;
          if (value !== value.trim()) failures.push(`${where} has leading or trailing space`);
          if (/ {2,}/.test(value)) failures.push(`${where} has a double space`);
          if (/\(s\)|\(e\)|\(ë\)|\(и\)|\bTODO\b|\bTBD\b|lorem ipsum|\bXXX\b/i.test(value)) failures.push(`${where} has a placeholder or "(s)" hack: ${value}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("uses each language's own quotation marks (sq «…», mk „…“, en \"…\" or “…”)", () => {
    const failures: string[] = [];
    for (const { name, set } of COPY_SETS) {
      for (const [key, value] of flattenEntries(set.sq)) {
        if (typeof value === "string" && /[„“"]/.test(value)) failures.push(`${name}.sq.${key}: ${value}`);
      }
      for (const [key, value] of flattenEntries(set.mk)) {
        if (typeof value === "string" && /[«»"]/.test(value)) failures.push(`${name}.mk.${key}: ${value}`);
      }
      for (const [key, value] of flattenEntries(set.en)) {
        if (typeof value === "string" && /[«»„]/.test(value)) failures.push(`${name}.en.${key}: ${value}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("gives every counted noun a one and an other form (…One / …Other), and the forms differ where the language inflects", () => {
    const failures: string[] = [];
    // Pairs whose two forms read the same in that language, on purpose.
    const SAME_FORMS = /(moreUpcoming|matchesToday)(One|Other)$/;
    for (const locale of LOCALES) {
      const entries = new Map(flattenEntries(copy[locale]));
      for (const [key, value] of entries) {
        const one = key.match(/^(.*)One$/);
        const other = key.match(/^(.*)Other$/);
        if (one && !entries.has(`${one[1]}Other`)) failures.push(`${locale}.${key} has no Other form`);
        if (other && !entries.has(`${other[1]}One`)) failures.push(`${locale}.${key} has no One form`);
        if (one && entries.has(`${one[1]}Other`) && !SAME_FORMS.test(key)) {
          const otherText = entries.get(`${one[1]}Other`);
          if (value === otherText) failures.push(`${locale}.${one[1]}: one and other are identical`);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
