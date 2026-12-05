import { copy, getCopy, type Locale } from "@ekipa/i18n";
import { formatPrice, formatScore, localeOfCopy, plural, pluralCategory, spotsText } from "../format";

const LOCALES: Locale[] = ["sq", "mk", "en"];

describe("pluralCategory (CLDR)", () => {
  it("sq and en: one only for exactly 1", () => {
    for (const locale of ["sq", "en"] as const) {
      expect(pluralCategory(locale, 1)).toBe("one");
      for (const n of [0, 2, 3, 5, 11, 21, 101]) expect([locale, n, pluralCategory(locale, n)]).toEqual([locale, n, "other"]);
    }
  });

  it("mk: one for n%10 = 1 and n%100 != 11", () => {
    for (const n of [1, 21, 31, 101, 121]) expect([n, pluralCategory("mk", n)]).toEqual([n, "one"]);
    for (const n of [0, 2, 3, 4, 5, 10, 11, 12, 13, 14, 20, 100, 111, 211]) {
      expect([n, pluralCategory("mk", n)]).toEqual([n, "other"]);
    }
  });

  it("fractions and non-numbers are other", () => {
    for (const locale of LOCALES) {
      expect(pluralCategory(locale, 1.5)).toBe("other");
      expect(pluralCategory(locale, Number.NaN)).toBe("other");
    }
  });
});

/** Counted nouns: copy key prefix, and the expected text for 1, 2, 11 and 21 per language. */
const COUNTED: ReadonlyArray<{
  name: string;
  forms: (c: ReturnType<typeof getCopy>) => { one: string; other: string };
  values?: Record<string, string | number>;
  key?: string;
  expected: Record<Locale, { 1: string; 2: string; 11: string; 21: string }>;
}> = [
  {
    name: "players",
    forms: (c) => ({ one: c.ui.teamPlayersOne, other: c.ui.teamPlayersOther }),
    expected: {
      en: { 1: "1 player", 2: "2 players", 11: "11 players", 21: "21 players" },
      sq: { 1: "1 lojtar", 2: "2 lojtarë", 11: "11 lojtarë", 21: "21 lojtarë" },
      mk: { 1: "1 играч", 2: "2 играчи", 11: "11 играчи", 21: "21 играч" },
    },
  },
  {
    name: "venues",
    forms: (c) => ({ one: c.venueResultCountOne, other: c.venueResultCountOther }),
    key: "count",
    expected: {
      en: { 1: "1 venue", 2: "2 venues", 11: "11 venues", 21: "21 venues" },
      sq: { 1: "1 fushë", 2: "2 fusha", 11: "11 fusha", 21: "21 fusha" },
      mk: { 1: "1 терен", 2: "2 терени", 11: "11 терени", 21: "21 терен" },
    },
  },
  {
    name: "tournament teams",
    forms: (c) => ({ one: c.tournamentTeamsCountOne, other: c.tournamentTeamsCountOther }),
    key: "count",
    expected: {
      en: { 1: "1 team", 2: "2 teams", 11: "11 teams", 21: "21 teams" },
      sq: { 1: "1 ekip", 2: "2 ekipe", 11: "11 ekipe", 21: "21 ekipe" },
      mk: { 1: "1 тим", 2: "2 тимови", 11: "11 тимови", 21: "21 тим" },
    },
  },
  {
    name: "members",
    forms: (c) => ({ one: c.teamAvailabilityMembersOne, other: c.teamAvailabilityMembersOther }),
    key: "count",
    expected: {
      en: { 1: "1 member", 2: "2 members", 11: "11 members", 21: "21 members" },
      sq: { 1: "1 anëtar", 2: "2 anëtarë", 11: "11 anëtarë", 21: "21 anëtarë" },
      mk: { 1: "1 член", 2: "2 членови", 11: "11 членови", 21: "21 член" },
    },
  },
  {
    name: "spots",
    forms: (c) => ({ one: c.ui.spotsOne, other: c.ui.spotsOther }),
    expected: {
      en: { 1: "1 spot", 2: "2 spots", 11: "11 spots", 21: "21 spots" },
      sq: { 1: "1 vend", 2: "2 vende", 11: "11 vende", 21: "21 vende" },
      mk: { 1: "1 место", 2: "2 места", 11: "11 места", 21: "21 место" },
    },
  },
];

describe("counted messages", () => {
  for (const item of COUNTED) {
    for (const locale of LOCALES) {
      it(`${item.name} in ${locale}`, () => {
        const forms = item.forms(getCopy(locale));
        for (const n of [1, 2, 11, 21] as const) {
          expect(plural(locale, n, forms, item.values, item.key)).toBe(item.expected[locale][n]);
        }
      });
    }
  }

  it("spots text uses the same forms (21 free in mk is 'one')", () => {
    expect(spotsText("mk", 1, 22).label).toBe("21 место");
    expect(spotsText("mk", 0, 12).label).toBe("12 места");
    expect(spotsText("sq", 9, 10).label).toBe("1 vend");
    expect(spotsText("en", 9, 10).label).toBe("1 spot");
    expect(spotsText("en", 0, 10).label).toBe("10 spots");
    expect(spotsText("en", 10, 10).label).toBe(getCopy("en").ui.spotsFull);
  });

  it("counts of results and games today agree in every language", () => {
    for (const locale of LOCALES) {
      const c = getCopy(locale);
      expect(plural(locale, 1, { one: c.search.emptyNarrowestOne, other: c.search.emptyNarrowestOther }, { filter: "x" })).toContain("1 ");
      expect(plural(locale, 1, { one: c.ui.matchesTodayOne, other: c.ui.matchesTodayOther })).toMatch(/^1 /);
    }
    const mk = getCopy("mk");
    expect(plural("mk", 21, { one: mk.ui.matchesTodayOne, other: mk.ui.matchesTodayOther })).toBe("21 натпревар денес");
    expect(plural("mk", 12, { one: mk.ui.matchesTodayOne, other: mk.ui.matchesTodayOther })).toBe("12 натпревари денес");
  });

  it("rate-limit seconds: '1 second' but '21 секунда' in Macedonian", () => {
    const seconds = (locale: Locale, n: number) => {
      const c = getCopy(locale);
      return plural(locale, n, { one: c.errors.rateLimitedOne, other: c.errors.rateLimitedOther }, {}, "seconds");
    };
    expect(seconds("en", 1)).toBe("Too many tries. Try again in 1 second.");
    expect(seconds("en", 30)).toBe("Too many tries. Try again in 30 seconds.");
    expect(seconds("mk", 21)).toContain("21 секунда");
    expect(seconds("mk", 22)).toContain("22 секунди");
    expect(seconds("sq", 1)).toContain("1 sekonde");
    expect(seconds("sq", 30)).toContain("30 sekondash");
  });

  it("finds the locale a copy object belongs to", () => {
    for (const locale of LOCALES) expect(localeOfCopy(copy[locale])).toBe(locale);
    expect(localeOfCopy({})).toBe("en");
  });

  it("no count message ever says '1 spots' or '1 players' (a '1' next to a plural form)", () => {
    for (const locale of ["en"] as const) {
      const c = getCopy(locale);
      for (const text of [c.ui.spotsOne, c.ui.teamPlayersOne, c.venueResultCountOne, c.tournamentTeamsCountOne, c.teamAvailabilityMembersOne]) {
        expect(text).not.toMatch(/s$/);
      }
    }
  });
});

describe("scores and prices", () => {
  it("scores use an en dash with thin spaces", () => {
    expect(formatScore(3, 2)).toBe("3 – 2");
  });

  it("prices follow the city's currency and the language's number format", () => {
    expect(formatPrice("sq", 3, "EUR")).toBe("3 €");
    expect(formatPrice("sq", 300, "MKD")).toBe("300 den");
    expect(formatPrice("mk", 300, "MKD")).toBe("300 ден");
    expect(formatPrice("sq", 400, "ALL")).toBe("400 L");
    expect(formatPrice("en", 3.5, "EUR")).toBe("3.50 €");
    expect(formatPrice("sq", 3.5, "EUR")).toBe("3,50 €");
  });
});
