import { SPORT_THEMES, getSportTheme } from "../sportTheme";

jest.mock("expo-secure-store");

describe("getSportTheme", () => {
  it("returns the theme for a known sport", () => {
    expect(getSportTheme("football")).toBe(SPORT_THEMES.football);
  });

  it("resolves aliases to their target sport", () => {
    expect(getSportTheme("counter-strike-2")).toBe(SPORT_THEMES.esports);
    expect(getSportTheme("table-tennis")).toBe(SPORT_THEMES.tennis);
    expect(getSportTheme("padel")).toBe(SPORT_THEMES.tennis);
  });

  it("falls back to the all-sports theme for unknown sports", () => {
    expect(getSportTheme("curling")).toBe(SPORT_THEMES.all);
  });

  it("falls back to the all-sports theme when no sport is given", () => {
    expect(getSportTheme(null)).toBe(SPORT_THEMES.all);
    expect(getSportTheme(undefined)).toBe(SPORT_THEMES.all);
    expect(getSportTheme("")).toBe(SPORT_THEMES.all);
  });
});
