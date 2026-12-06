import { Image } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MatchRow } from "../ui";
import { PHOTO_SPORT_IDS, SPORT_PHOTO_OPACITY, sportImageSource, usesGenericImage } from "../sportImages";
import { SPORT_IDS } from "../sports";
import { color, textColor } from "../tokens";

describe("sport image registry", () => {
  it("keeps the photo between 8 and 15 percent so it stays texture", () => {
    expect(SPORT_PHOTO_OPACITY).toBeGreaterThanOrEqual(0.08);
    expect(SPORT_PHOTO_OPACITY).toBeLessThanOrEqual(0.15);
  });

  it("has a photograph for every sport except table tennis (which uses the generic image)", () => {
    const withoutPhoto = SPORT_IDS.filter((id) => !PHOTO_SPORT_IDS.includes(id) && id !== "padel");
    expect(withoutPhoto).toEqual(["table-tennis"]);
  });

  it.each([
    ["football", "football"],
    ["futsal", "football"],
    ["padel", "tennis"],
    ["counter-strike-2", "esports"],
  ])("maps %s to the %s photo", (slug, same) => {
    expect(sportImageSource(slug)).toBe(sportImageSource(same));
    expect(usesGenericImage(slug)).toBe(false);
  });

  it.each(["table-tennis", "chess", "", null, undefined])("falls back to the generic image for %p", (slug) => {
    expect(usesGenericImage(slug)).toBe(true);
  });

  it("never shows two different sports with the same photo by mistake", () => {
    const football = sportImageSource("football");
    expect(sportImageSource("basketball")).not.toBe(football);
    expect(sportImageSource("volleyball")).not.toBe(football);
  });
});

function channel(value: number) {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function luminance(rgb: [number, number, number]) {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}
function hex(value: string): [number, number, number] {
  const n = parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

describe("text on a card with a photo", () => {
  // Worst case: a pure white pixel of the photo at full opacity under the lightest part of the overlay.
  it.each(["text", "textSecondary"] as const)("%s stays readable (4.5:1) over the brightest possible photo pixel", (name) => {
    const bg = hex(color.bg);
    const lifted = bg.map((c) => c * (1 - SPORT_PHOTO_OPACITY) + 255 * SPORT_PHOTO_OPACITY) as [number, number, number];
    const fg = hex(textColor[name]);
    const [hi, lo] = [luminance(fg), luminance(lifted)].sort((a, b) => b - a);
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

async function render(element: React.ReactElement): Promise<ReactTestRenderer> {
  let tree: ReactTestRenderer | undefined;
  await act(async () => {
    tree = create(element);
  });
  if (!tree) throw new Error("did not render");
  return tree;
}

describe("MatchRow with a sport photo", () => {
  const props = {
    locale: "en" as const,
    time: "20:00",
    dayLabel: "Today",
    title: "Thursday five-a-side",
    sport: { slug: "football", name: "Football" },
    taken: 6,
    capacity: 10,
  };

  it("draws the photo behind the row, hidden from screen readers and from touches", async () => {
    const tree = await render(<MatchRow {...props} testID="row" onPress={() => undefined} />);
    const photo = tree.root.findAll((node) => node.props.testID === "row-photo" && typeof node.type === "string")[0];
    expect(photo.props.accessible).toBe(false);
    expect(photo.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(photo.props.pointerEvents).toBe("none");
    const image = tree.root.findAllByType(Image)[0];
    expect(image.props.source).toBe(sportImageSource("football"));
  });

  it("still reads as one sentence and stays pressable", async () => {
    const onPress = jest.fn();
    const tree = await render(<MatchRow {...props} testID="row" onPress={onPress} />);
    const button = tree.root.findAll((node) => node.props.accessibilityRole === "button" && typeof node.props.onPress === "function")[0];
    expect(button.props.accessibilityLabel).toContain("Thursday five-a-side");
    expect(button.props.accessibilityLabel).toContain("Football");
    button.props.onPress();
    expect(onPress).toHaveBeenCalled();
  });

  it("uses the generic image for a sport without a photo", async () => {
    const tree = await render(<MatchRow {...props} sport={{ slug: "table-tennis", name: "Table tennis" }} />);
    expect(tree.root.findAllByType(Image)[0].props.source).toBe(sportImageSource("table-tennis"));
  });
});
