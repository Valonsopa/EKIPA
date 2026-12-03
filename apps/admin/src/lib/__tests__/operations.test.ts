import { adminOperationsCopy, type Locale } from "@ekipa/i18n";
import {
  AUDIT_ACTIONS,
  buildListQuery,
  DASHBOARD_COUNTS,
  isDashboard,
  isUserDetail,
  LIST_FILTERS,
  MATCH_STATUSES,
  parseReason,
  parseSuspension,
  POST_STATUSES,
  STAFF_ROLES,
  TOURNAMENT_STATUSES,
  USER_STATUSES,
} from "../operations";

function flatten(value: unknown, prefix = ""): [string, unknown][] {
  if (typeof value !== "object" || value === null) return [[prefix, value]];
  return Object.entries(value).flatMap(([key, child]) => flatten(child, prefix ? `${prefix}.${key}` : key));
}

const LOCALES: Locale[] = ["sq", "mk", "en"];

describe("admin operations text", () => {
  it("has the same keys, non-empty text and the same {placeholders} in Albanian, Macedonian and English", () => {
    const english = new Map(flatten(adminOperationsCopy.en));
    for (const locale of LOCALES) {
      const entries = flatten(adminOperationsCopy[locale]);
      expect(entries.map(([key]) => key).sort()).toEqual([...english.keys()].sort());
      for (const [key, value] of entries) {
        expect([locale, key, typeof value === "string" && value.trim() !== ""]).toEqual([locale, key, true]);
        const placeholders = (text: unknown) => (typeof text === "string" ? text.match(/\{\w+\}/g) ?? [] : []);
        expect([locale, key, placeholders(value)]).toEqual([locale, key, placeholders(english.get(key))]);
      }
    }
  });

  it("names every status, role, audit action and dashboard count in every language", () => {
    for (const locale of LOCALES) {
      const text = adminOperationsCopy[locale];
      for (const status of USER_STATUSES) expect(text.users.statuses[status]).toBeTruthy();
      for (const role of STAFF_ROLES) expect(text.users.roleNames[role]).toBeTruthy();
      for (const status of POST_STATUSES) expect(text.content.statuses[status]).toBeTruthy();
      for (const status of MATCH_STATUSES) expect(text.matches.statuses[status]).toBeTruthy();
      for (const status of TOURNAMENT_STATUSES) expect(text.tournaments.statuses[status]).toBeTruthy();
      for (const action of AUDIT_ACTIONS) expect(text.auditAction[action]).toBeTruthy();
      for (const count of DASHBOARD_COUNTS) expect(text.dashboard.counts[count]).toBeTruthy();
    }
    expect(adminOperationsCopy.sq.dashboard.title).not.toBe(adminOperationsCopy.en.dashboard.title);
    expect(adminOperationsCopy.mk.dashboard.title).not.toBe(adminOperationsCopy.en.dashboard.title);
  });
});

describe("admin operations request checks", () => {
  it("accepts a trimmed reason of 5 to 500 characters", () => {
    expect(parseReason({ reason: "  Spam links  ", other: 1 })).toEqual({ reason: "Spam links" });
    expect(parseReason({ reason: "abcd" })).toBeNull();
    expect(parseReason({ reason: "x".repeat(501) })).toBeNull();
    expect(parseReason({ reason: 12345 })).toBeNull();
    expect(parseReason(null)).toBeNull();
  });

  it("accepts a suspension of 1 to 8760 whole hours", () => {
    expect(parseSuspension({ reason: "Threats in chat", durationHours: "24" }))
      .toEqual({ reason: "Threats in chat", durationHours: 24 });
    expect(parseSuspension({ reason: "Threats in chat", durationHours: 8760 })).not.toBeNull();
    for (const hours of [0, 8761, 2.5, "", "1e3", "-4", null, undefined]) {
      expect(parseSuspension({ reason: "Threats in chat", durationHours: hours })).toBeNull();
    }
  });

  it("rebuilds list queries from known filters only", () => {
    expect(buildListQuery(new URLSearchParams("q=ana&status=ACTIVE"), LIST_FILTERS.users)).toBe("?q=ana&status=ACTIVE");
    expect(buildListQuery(new URLSearchParams(""), LIST_FILTERS.users)).toBe("");
    expect(buildListQuery(new URLSearchParams("activity=football"), LIST_FILTERS.users)).toBeNull();
    expect(buildListQuery(new URLSearchParams("role=MODERATOR"), LIST_FILTERS.posts)).toBeNull();
    expect(buildListQuery(new URLSearchParams("activity=Football"), LIST_FILTERS.matches)).toBeNull();
    expect(buildListQuery(new URLSearchParams("offset=1000000"), LIST_FILTERS.tournaments)).toBeNull();
  });

  it("recognises API answers and rejects malformed ones", () => {
    const counts = Object.fromEntries(DASHBOARD_COUNTS.map((key) => [key, 1]));
    expect(isDashboard({ ...counts, generatedAt: "2026-12-03T10:00:00Z" })).toBe(true);
    expect(isDashboard({ ...counts, openReports: "1", generatedAt: "2026-12-03T10:00:00Z" })).toBe(false);
    expect(isUserDetail({ user: { id: "x", status: "ACTIVE", roles: [], openReports: 0 }, activities: [],
      history: [{ id: "h", action: "NOT_AN_ACTION", reason: "r", occurredAt: "t" }] })).toBe(false);
  });
});
