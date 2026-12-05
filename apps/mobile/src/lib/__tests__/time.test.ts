import { getCopy, type Locale } from "@ekipa/i18n";
import {
  addDays,
  atTime,
  dayKey,
  dayLabel,
  formatDateTime,
  formatFullDateTime,
  formatLongDate,
  formatNumber,
  formatShortDate,
  formatTime,
  localeTag,
  tonightRange,
} from "../time";

const LOCALES: Locale[] = ["sq", "mk", "en"];

// Wednesday 9 December 2026, 21:00 in Skopje (CET, UTC+1) and 05:05 on Sunday 12 July 2026 (CEST, UTC+2).
const WINTER = new Date("2026-12-09T20:00:00Z");
const SUMMER_MORNING = new Date("2026-07-12T03:05:00Z");

describe("dates and times with Intl", () => {
  it("uses region tags for the three languages", () => {
    expect(LOCALES.map(localeTag)).toEqual(["sq-AL", "mk-MK", "en-GB"]);
  });

  it("shows time on a 24-hour clock with two digits in every language (never AM/PM)", () => {
    for (const locale of LOCALES) {
      expect(formatTime(locale, WINTER)).toBe("21:00");
      expect(formatTime(locale, SUMMER_MORNING)).toBe("05:05");
      expect(formatTime(locale, "2026-12-09T23:30:00Z")).toBe("00:30");
      expect(formatTime(locale, WINTER)).not.toMatch(/[AaPp]\.?[Mm]|m\.d\.|p\.d\./);
    }
  });

  it("uses the match city's time zone, not the device's (summer is UTC+2)", () => {
    expect(formatTime("en", "2026-07-12T19:00:00Z")).toBe("21:00");
    expect(formatTime("en", "2026-12-09T19:00:00Z")).toBe("20:00");
  });

  it("names weekdays and months in the user's language", () => {
    const long = Object.fromEntries(LOCALES.map((locale) => [locale, formatLongDate(locale, WINTER)])) as Record<Locale, string>;
    expect(long.sq).toMatch(/mërkurë/);
    expect(long.sq).toMatch(/dhjetor/);
    expect(long.mk).toMatch(/среда/);
    expect(long.mk).toMatch(/декември/);
    expect(long.en).toMatch(/Wednesday/);
    expect(long.en).toMatch(/December/);
    for (const locale of LOCALES) expect(long[locale]).toMatch(/\b9\b/);
  });

  it("short dates keep the day number and a localized month abbreviation", () => {
    expect(formatShortDate("sq", WINTER)).toMatch(/dhj/);
    expect(formatShortDate("mk", WINTER)).toMatch(/дек/);
    expect(formatShortDate("en", WINTER)).toMatch(/Dec/);
    for (const locale of LOCALES) expect(formatShortDate(locale, WINTER)).toMatch(/\b9\b/);
  });

  it("date with time reads '9 <month>, 21:00' without a 12-hour marker", () => {
    expect(formatDateTime("sq", WINTER)).toMatch(/^9 dhj,? 21:00$/);
    expect(formatDateTime("mk", WINTER)).toMatch(/^9 дек\.?,? 21:00$/);
    expect(formatDateTime("en", WINTER)).toMatch(/^9 Dec,? 21:00$/);
  });

  it("far dates carry the year", () => {
    for (const locale of LOCALES) expect(formatFullDateTime(locale, "2027-12-09T20:00:00Z")).toMatch(/2027/);
    for (const locale of LOCALES) expect(formatFullDateTime(locale, "2027-12-09T20:00:00Z")).toMatch(/21:00/);
  });

  it("relative day labels are translated: today, tomorrow, then the short date", () => {
    const now = new Date("2026-12-09T08:00:00Z");
    for (const locale of LOCALES) {
      const ui = getCopy(locale).ui;
      expect(dayLabel(locale, "2026-12-09T20:00:00Z", now)).toBe(ui.today);
      expect(dayLabel(locale, "2026-12-10T20:00:00Z", now)).toBe(ui.tomorrow);
      expect(dayLabel(locale, "2026-12-11T20:00:00Z", now)).toBe(formatShortDate(locale, "2026-12-11T20:00:00Z"));
    }
    expect(dayLabel("sq", "2026-12-09T20:00:00Z", now)).toBe("Sot");
    expect(dayLabel("mk", "2026-12-10T20:00:00Z", now)).toBe("Утре");
  });

  it("day boundaries follow the city: 00:30 Skopje on the 10th is still 'tomorrow' for a user at 23:00 UTC on the 9th", () => {
    const now = new Date("2026-12-09T22:50:00Z"); // 23:50 in Skopje, still the 9th
    expect(dayLabel("en", "2026-12-09T23:30:00Z", now)).toBe("Tomorrow"); // 00:30 on the 10th
    expect(dayKey(new Date("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
  });

  it("day arithmetic and wall-clock times survive the daylight-saving change", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(formatTime("en", atTime("2026-03-29", 21, 0))).toBe("21:00");
    expect(formatTime("en", atTime("2026-10-25", 21, 0))).toBe("21:00");
  });

  it("'tonight' runs until 04:00 the next morning", () => {
    const { to } = tonightRange(new Date("2026-12-09T20:00:00Z"));
    expect(formatTime("en", to)).toBe("04:00");
    expect(dayKey(to)).toBe("2026-12-10");
  });

  it("numbers use the language's grouping", () => {
    expect(formatNumber("en", 1234567)).toBe("1,234,567");
    expect(formatNumber("sq", 1234567)).not.toBe("1,234,567");
    expect(formatNumber("mk", 1234567)).toMatch(/1.234.567/);
  });
});
