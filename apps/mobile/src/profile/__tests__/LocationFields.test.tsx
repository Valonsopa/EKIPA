import { act, create } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { LocationFields, flagEmoji, type LocationValue } from "../LocationFields";
import { BIO_MAX } from "../ProfileSubScreens";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const empty: LocationValue = { countryCode: null, cityId: null, cityText: "", showFlag: false };

describe("LocationFields", () => {
  it("turns a country code into a flag and ignores anything else", () => {
    expect(flagEmoji("mk")).toBe("🇲🇰");
    expect(flagEmoji("XK")).toBe("🇽🇰");
    expect(flagEmoji("MKD")).toBe("");
    expect(flagEmoji(null)).toBe("");
  });

  it("keeps the bio limit equal to the server column", () => {
    expect(BIO_MAX).toBe(280);
    for (const locale of ["sq", "mk", "en"] as const) {
      expect(getCopy(locale).profileUi.bioHelper).toContain("280");
    }
  });

  it("works offline with the pilot countries and cities and drops the city when the country changes", async () => {
    const changes: LocationValue[] = [];
    let renderer: ReturnType<typeof create> | undefined;
    await act(async () => {
      renderer = create(<LocationFields locale="en" value={{ ...empty, countryCode: "MK", cityId: "skopje", cityText: "Skopje" }} onChange={(v) => changes.push(v)} />);
    });
    const root = renderer!.root;
    const cityChips = root.findAll((n) => n.props.accessibilityRole === "radio" && n.props.accessibilityLabel === "Skopje");
    expect(cityChips.length).toBeGreaterThan(0);
    const albania = root.findAll((n) => n.props.accessibilityRole === "radio" && String(n.props.accessibilityLabel).includes("AL"))[0];
    await act(async () => albania.props.onPress());
    expect(changes.at(-1)).toMatchObject({ countryCode: "AL", cityId: null, cityText: "" });
  });

  it("has the new strings in every language", () => {
    for (const locale of ["sq", "mk", "en"] as const) {
      const t = getCopy(locale).profileUi;
      for (const key of ["countryLabel", "cityPickLabel", "citySearchPlaceholder", "cityCustomHelper", "showFlagLabel", "showFlagHelper"] as const) {
        expect(t[key].length).toBeGreaterThan(2);
      }
    }
  });
});
