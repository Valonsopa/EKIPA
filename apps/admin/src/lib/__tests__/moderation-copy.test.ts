import { adminModerationCopy, type Locale } from "@ekipa/i18n";
import { DECISIONS, REPORT_STATUSES } from "../moderation";

function flatten(value: unknown, prefix = ""): [string, unknown][] {
  if (typeof value !== "object" || value === null) return [[prefix, value]];
  return Object.entries(value).flatMap(([key, child]) => flatten(child, prefix ? `${prefix}.${key}` : key));
}

const LOCALES: Locale[] = ["sq", "mk", "en"];

describe("moderation queue text", () => {
  it("has the same keys, non-empty text and the same {placeholders} in Albanian, Macedonian and English", () => {
    const english = new Map(flatten(adminModerationCopy.en));
    for (const locale of LOCALES) {
      const entries = flatten(adminModerationCopy[locale]);
      expect(entries.map(([key]) => key).sort()).toEqual([...english.keys()].sort());
      for (const [key, value] of entries) {
        expect([locale, key, typeof value === "string" && value.trim() !== ""]).toEqual([locale, key, true]);
        const placeholders = (text: unknown) => (typeof text === "string" ? text.match(/\{\w+\}/g) ?? [] : []);
        expect([locale, key, placeholders(value)]).toEqual([locale, key, placeholders(english.get(key))]);
      }
    }
  });

  it("names every report state and every moderator decision", () => {
    for (const locale of LOCALES) {
      for (const status of REPORT_STATUSES) expect(adminModerationCopy[locale].status[status]).toBeTruthy();
      for (const decision of DECISIONS) expect(adminModerationCopy[locale].action[decision]).toBeTruthy();
    }
    expect(adminModerationCopy.sq.title).not.toBe(adminModerationCopy.en.title);
    expect(adminModerationCopy.mk.title).not.toBe(adminModerationCopy.en.title);
  });
});
