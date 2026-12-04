import glyphMap from "@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json";
import { ICONS } from "../icons";
import { SPORT_IDS, sportIconName } from "../sports";
import { SPORT_THEMES, getSportTheme } from "../sportTheme";
import { brand } from "../tokens";

jest.mock("expo-secure-store");

describe("icon allowlist", () => {
  it("only names glyphs that exist in MaterialCommunityIcons", () => {
    const glyphs: Record<string, number> = glyphMap;
    const missing = Object.values(ICONS).filter((name) => !(name in glyphs));
    expect(missing).toEqual([]);
  });

  it("gives every known sport its own glyph and unknown sports the generic one", () => {
    for (const id of SPORT_IDS) expect(sportIconName(id)).not.toBe("sportGeneric");
    expect(sportIconName("counter-strike-2")).toBe("esports");
    expect(sportIconName("curling")).toBe("sportGeneric");
  });
});

describe("retired sport recolouring", () => {
  it("uses the one brand accent for every sport", () => {
    for (const theme of Object.values(SPORT_THEMES)) expect(theme.accent).toBe(brand[500]);
    expect(getSportTheme("basketball").accent).toBe(brand[500]);
  });
});
