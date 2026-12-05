import { formatNumber, formatTime, localeTag } from "../format";

// Times are shown in UTC (the table headings say so).
const WINTER = "2026-12-09T21:00:00Z";
const SUMMER_MORNING = "2026-07-12T05:05:00Z";

describe("admin date and number formatting", () => {
  it("uses region tags", () => {
    expect((["sq", "mk", "en"] as const).map(localeTag)).toEqual(["sq-AL", "mk-MK", "en-GB"]);
  });

  it("shows 24-hour times with two digits in every language, never AM/PM or 'm.d.'", () => {
    for (const locale of ["sq", "mk", "en"] as const) {
      expect(formatTime(WINTER, locale)).toMatch(/21:00$/);
      expect(formatTime(SUMMER_MORNING, locale)).toMatch(/05:05$/);
      expect(formatTime(WINTER, locale)).not.toMatch(/[AaPp]\.?[Mm]\b|m\.d\.|p\.d\./);
    }
  });

  it("names the month in the language and puts the day first", () => {
    expect(formatTime(WINTER, "sq")).toMatch(/^9 dhj 2026, 21:00$/);
    expect(formatTime(WINTER, "mk")).toMatch(/^9 дек\.? 2026( г\.)?, 21:00$/);
    expect(formatTime(WINTER, "en")).toBe("9 Dec 2026, 21:00");
  });

  it("is the same wherever the server or browser runs (fixed zone), and midnight is 00:00 not 24:00", () => {
    expect(formatTime("2026-12-10T00:30:00Z", "en")).toBe("10 Dec 2026, 00:30");
  });

  it("gives an em dash for missing or invalid dates", () => {
    expect(formatTime(null, "sq")).toBe("—");
    expect(formatTime(undefined, "sq")).toBe("—");
    expect(formatTime("not a date", "en")).toBe("—");
  });

  it("groups numbers by language", () => {
    expect(formatNumber(1234567, "en")).toBe("1,234,567");
    expect(formatNumber(12, "mk")).toBe("12");
  });
});
