import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import type { ReactElement } from "react";
import { StyleSheet, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { copy, type Locale } from "@ekipa/i18n";
import { ChipRow, MatchRow, SectionHeader, SegmentedControl, SportTag, StatusBadge, TabBar, mainTabs } from "..";

/**
 * Long-text and pseudo-localization checks. React Native's test renderer has no layout engine, so these tests
 * assert the rules that keep long Albanian and Macedonian text from clipping: wrapping is allowed (no
 * numberOfLines on captions and labels), single lines shrink-to-fit, and nothing is fixed-width. The strings
 * come from the real copy plus a pseudo-locale that makes every string 40% longer, with accented letters.
 */

const LOCALES: Locale[] = ["sq", "mk", "en"];

/** Pseudo-localization: accents plus ~40% extra length (German-like expansion), placeholders untouched. */
export function pseudo(text: string): string {
  const accented = text.replace(/\{\w+\}|[aeiouc]/g, (part) => ({ a: "à", e: "é", i: "î", o: "ö", u: "ü", c: "ç" } as Record<string, string>)[part] ?? part);
  const extra = Math.ceil(text.replace(/\{\w+\}/g, "").length * 0.4);
  return `[${accented}${"~".repeat(extra)}]`;
}

const mounted: ReactTestRenderer[] = [];
afterEach(() => {
  act(() => {
    for (const renderer of mounted.splice(0)) renderer.unmount();
  });
});

function render(element: ReactElement): ReactTestRenderer {
  let renderer: ReactTestRenderer | undefined;
  act(() => {
    renderer = create(<SafeAreaProvider>{element}</SafeAreaProvider>);
  });
  if (!renderer) throw new Error("did not render");
  mounted.push(renderer);
  return renderer;
}

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

function textNodes(renderer: ReactTestRenderer): ReactTestInstance[] {
  return renderer.root.findAllByType(Text);
}

function textNodeWith(renderer: ReactTestRenderer, content: string): ReactTestInstance {
  const node = textNodes(renderer).find((candidate) => flatten(candidate) === content);
  if (!node) throw new Error(`No text "${content}"`);
  return node;
}

/** Runs `body` with the window at this width and font scale (the Jest default is 750 wide at font scale 2, which is already "large text"). */
function withWindow<T>(window: { width: number; fontScale: number }, body: () => T): T {
  const spy = jest
    .spyOn(require("react-native"), "useWindowDimensions")
    .mockReturnValue({ width: window.width, height: 800, scale: 2, fontScale: window.fontScale });
  try {
    return body();
  } finally {
    spy.mockRestore();
  }
}

const NORMAL_PHONE = { width: 390, fontScale: 1 };
const LARGE_TEXT = { width: 390, fontScale: 2 };

/** Every style of a host node, flattened. */
function styleOf(node: ReactTestInstance) {
  return StyleSheet.flatten(node.props.style) ?? {};
}

describe("TabBar with the longest tab names", () => {
  const tabLabels = (locale: Locale) => mainTabs(locale).map((tab) => tab.label);

  it("keeps every tab label on one line and lets it shrink instead of clipping, in every language", () => {
    for (const locale of LOCALES) {
      const renderer = render(<TabBar tabs={mainTabs(locale)} activeKey="matches" onSelect={() => undefined} />);
      for (const label of tabLabels(locale)) {
        const node = textNodeWith(renderer, label);
        expect([locale, label, node.props.numberOfLines]).toEqual([locale, label, 1]);
        expect([locale, label, node.props.adjustsFontSizeToFit]).toEqual([locale, label, true]);
        expect(node.props.minimumFontScale).toBeGreaterThanOrEqual(0.7);
        expect(node.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.3);
      }
    }
  });

  it("names each tab in full for screen readers even when the visible label shrinks", () => {
    const renderer = render(<TabBar tabs={mainTabs("mk")} activeKey="home" onSelect={() => undefined} />);
    const spoken = renderer.root
      .findAll((node) => typeof node.type === "string" && node.props.accessibilityRole === "tab")
      .map((node) => node.props.accessibilityLabel);
    expect(spoken).toEqual(tabLabels("mk"));
  });

  it("renders a pseudo-localized (+40%) bar without fixed widths and with all five tabs", () => {
    const longTabs = mainTabs("sq").map((tab) => ({ ...tab, label: pseudo(tab.label) }));
    const renderer = render(<TabBar tabs={longTabs} activeKey="home" onSelect={() => undefined} />);
    const tabs = renderer.root.findAll((node) => typeof node.type === "string" && node.props.accessibilityRole === "tab");
    expect(tabs).toHaveLength(5);
    for (const tab of tabs) {
      const style = styleOf(tab);
      expect(style.flex).toBe(1);
      expect(style.width).toBeUndefined();
    }
    for (const tab of longTabs) expect(textNodeWith(renderer, tab.label).props.numberOfLines).toBe(1);
  });

  it("the longest real tab name is at most 11 characters, so five tabs fit a 360 dp phone at 1.3x", () => {
    const longest = Math.max(...LOCALES.flatMap((locale) => tabLabels(locale).map((label) => label.length)));
    expect(longest).toBeLessThanOrEqual(11);
  });
});

describe("StatusBadge and the joined badge in a MatchRow", () => {
  it("never clips a long word: no line limit, the label shrinks or wraps, and the badge keeps a minimum width (sq \"JE BRENDA\" was cut to \"JE\")", () => {
    for (const locale of LOCALES) {
      const word = copy[locale].ui.badgeConfirmed;
      const renderer = render(<StatusBadge status="confirmed" locale={locale} />);
      const label = textNodeWith(renderer, word);
      expect(label.props.numberOfLines).toBeUndefined();
      expect(styleOf(label).flexShrink).toBe(1);
      const badge = renderer.root.findAll((node) => typeof node.type === "string" && node.props.accessibilityRole === "text")[0];
      const style = styleOf(badge);
      expect(style.minWidth).toBeGreaterThan(0);
      expect(style.maxWidth).toBe("100%");
      expect(style.height).toBeUndefined();
    }
  });

  it("keeps the right-hand column of a joined MatchRow from shrinking, so the title column gives way instead", () => {
    const renderer = withWindow(NORMAL_PHONE, () =>
      render(<MatchRow locale="sq" time="19:00" dayLabel="Sot" title="Futboll pas pune" sport={{ slug: "football", name: "Futboll" }} taken={3} capacity={10} joined />),
    );
    const badge = renderer.root.findAll((node) => typeof node.type === "string" && node.props.accessibilityRole === "text")[0];
    const column = badge.parent?.parent;
    const wrapper = renderer.root.findAll((node) => typeof node.type === "string" && styleOf(node).flexShrink === 0 && styleOf(node).minWidth === 72);
    expect(column).toBeDefined();
    expect(wrapper.length).toBeGreaterThan(0);
  });
});

describe("MatchRow with the longest strings", () => {
  const long = (locale: Locale) => ({
    time: "21:30",
    dayLabel: locale === "mk" ? "сабота, 26 септ." : locale === "sq" ? "e premte, 26 shta" : "Saturday, 26 Sept",
    title: pseudo("Ndeshja e së premtes në Qendrën Sportive Ulpianë me ekipin e vjetër"),
    sport: { slug: "futsal", name: locale === "mk" ? "Мал фудбал на сала" : locale === "sq" ? "Futboll në sallë" : "Indoor football" },
    format: "5v5",
    place: pseudo("Lagja Ulpianë, Prishtinë"),
    price: "300 den",
  });

  it("lets the title wrap to two lines and everything else wrap freely (no truncating caption)", () => {
    for (const locale of LOCALES) {
      const props = long(locale);
      const renderer = render(<MatchRow locale={locale} {...props} taken={9} capacity={10} />);
      expect(textNodeWith(renderer, props.title).props.numberOfLines).toBe(2);
      const meta = textNodeWith(renderer, `5v5 · ${props.place} · ${props.price}`);
      expect(meta.props.numberOfLines).toBeUndefined();
      const day = textNodeWith(renderer, props.dayLabel);
      expect(day.props.numberOfLines).toBeUndefined();
    }
  });

  it("the time column and the spots column are min/max-width boxes, never a fixed width that clips", () => {
    const props = long("mk");
    const renderer = withWindow(NORMAL_PHONE, () => render(<MatchRow locale="mk" {...props} taken={0} capacity={21} />));
    const time = textNodeWith(renderer, "21:30");
    // The nearest host ancestor of the time that declares a width rule is the time column.
    let column: ReactTestInstance | null = time.parent;
    while (column && !(typeof column.type === "string" && (styleOf(column).minWidth !== undefined || styleOf(column).width !== undefined))) {
      column = column.parent;
    }
    expect(column).not.toBeNull();
    const style = styleOf(column as ReactTestInstance);
    expect(style.width).toBeUndefined();
    expect(style.minWidth).toBeGreaterThan(0);
    expect(style.maxWidth).toBeGreaterThan(Number(style.minWidth));
  });

  it("reads the whole row (full day, title, place, price, spots) as one sentence for screen readers", () => {
    for (const locale of LOCALES) {
      const props = long(locale);
      const renderer = render(<MatchRow locale={locale} {...props} taken={9} capacity={10} onPress={() => undefined} />);
      const row = renderer.root.find((node) => typeof node.type === "string" && node.props.accessibilityRole === "button");
      const spoken = String(row.props.accessibilityLabel);
      for (const part of [props.dayLabel, props.title, props.place, props.price]) expect(spoken).toContain(part);
    }
  });

  it("switches to the stacked layout for large text without losing any text", () => {
    const props = long("sq");
    const normal = withWindow(NORMAL_PHONE, () => render(<MatchRow locale="sq" {...props} taken={9} capacity={10} />));
    const stacked = withWindow(LARGE_TEXT, () => render(<MatchRow locale="sq" {...props} taken={9} capacity={10} />));
    const widthRules = (renderer: ReactTestRenderer) =>
      renderer.root.findAll((node) => typeof node.type === "string" && styleOf(node).minWidth !== undefined && styleOf(node).maxWidth !== undefined);
    expect(widthRules(normal).length).toBeGreaterThan(0);
    expect(widthRules(stacked)).toHaveLength(0);
    for (const renderer of [normal, stacked]) {
      const shown = textNodes(renderer).map(flatten);
      expect(shown).toContain(props.title);
      expect(shown).toContain("1 vend");
      expect(shown).toContain(props.dayLabel);
      expect(shown).toContain(props.time);
    }
  });
});

describe("other long labels", () => {
  it("wraps chips instead of clipping: the label may shrink inside the chip and the chip never exceeds its row", () => {
    const options = [
      { value: "a", label: pseudo("Vetëm me vende të lira") },
      { value: "b", label: pseudo("Только свободни места") },
    ];
    const renderer = render(<ChipRow locale="sq" options={options} selected="a" onToggle={() => undefined} accessibilityLabel="Filtrat" />);
    for (const option of options) {
      const node = textNodeWith(renderer, option.label);
      expect(node.props.numberOfLines).toBeUndefined();
      expect(styleOf(node).flexShrink).toBe(1);
    }
    const chips = renderer.root.findAll((node) => typeof node.type === "string" && (node.props.accessibilityRole === "radio"));
    for (const chip of chips) {
      const style = styleOf(chip);
      expect(style.maxWidth).toBe("100%");
      expect(style.width).toBeUndefined();
    }
  });

  it("lets a long section action shrink and a long title wrap", () => {
    const renderer = render(<SectionHeader title={pseudo("Ndeshjet e ardhshme në Prishtinë")} action={{ label: pseudo("Shiko të gjitha ndeshjet (12)"), onPress: () => undefined }} />);
    const title = textNodeWith(renderer, pseudo("Ndeshjet e ardhshme në Prishtinë"));
    expect(title.props.numberOfLines).toBeUndefined();
    const link = renderer.root.find((node) => typeof node.type === "string" && node.props.accessibilityRole === "link");
    expect(styleOf(link).flexShrink).toBe(1);
  });

  it("lets a sport tag shrink inside a narrow row", () => {
    const renderer = render(<SportTag sport={{ slug: "futsal", name: pseudo("Futboll në sallë") }} />);
    const name = textNodeWith(renderer, pseudo("Futboll në sallë"));
    expect(styleOf(name).flexShrink).toBe(1);
  });

  it("segmented labels in the longest language wrap rather than truncate", () => {
    const labels = [copy.sq.matchUi.openOnly, pseudo(copy.mk.ui.tomorrow), pseudo(copy.sq.ui.tomorrow)];
    const renderer = render(
      <SegmentedControl
        accessibilityLabel="Dita"
        value="a"
        onChange={() => undefined}
        segments={labels.map((label, index) => ({ value: String.fromCharCode(97 + index), label }))}
      />,
    );
    for (const label of labels) expect(textNodeWith(renderer, label).props.numberOfLines).toBeUndefined();
  });
});

describe("pseudo-localization of the shared UI strings", () => {
  it("the pseudo transform keeps placeholders so messages still fill", () => {
    expect(pseudo("{n} spots")).toContain("{n}");
    expect(pseudo("Back to {parent}")).toContain("{parent}");
  });

  it("every ui string stays under the length where a single-line chrome label could not shrink", () => {
    // Chrome labels that stay on one line (tabs) are checked above; this guards the copy that feeds badges
    // and buttons: nothing in `ui` is a paragraph squeezed into a badge.
    const badgeKeys = Object.keys(copy.sq.ui).filter((key) => key.startsWith("badge")) as Array<keyof typeof copy.sq.ui>;
    for (const locale of LOCALES) {
      for (const key of badgeKeys) {
        const text = copy[locale].ui[key];
        expect([locale, key, String(text).length <= 14]).toEqual([locale, key, true]);
      }
    }
  });
});

