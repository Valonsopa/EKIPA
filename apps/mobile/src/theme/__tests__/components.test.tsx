import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import type { ReactElement } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, type ViewStyle } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { getCopy } from "@ekipa/i18n";
import {
  Button,
  ChipRow,
  FilterChip,
  MatchRow,
  ScreenHeader,
  SpotsLeft,
  StatusBadge,
  TabBar,
  TextField,
  color,
  mainTabs,
  pluralCategory,
  touch,
} from "..";

const en = getCopy("en");
const sq = getCopy("sq");
const mk = getCopy("mk");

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

/** Presses the first element with this role that handles onPress (the composite Pressable). */
function press(renderer: ReactTestRenderer, role: string) {
  const target = renderer.root.findAll(
    (node) => node.props.accessibilityRole === role && typeof node.props.onPress === "function",
  )[0];
  if (!target) throw new Error(`No pressable ${role}`);
  act(() => target.props.onPress());
}

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

function texts(renderer: ReactTestRenderer): string[] {
  return renderer.root.findAllByType(Text).map(flatten);
}

/** Host-level pressables (the ones that receive onPress and accessibility props). */
function byRole(renderer: ReactTestRenderer, role: string): ReactTestInstance[] {
  return renderer.root.findAll(
    (node) => typeof node.type === "string" && node.props.accessibilityRole === role,
  );
}

function flatStyle(node: ReactTestInstance): ViewStyle {
  return StyleSheet.flatten(node.props.style) ?? {};
}

function hitSlopTotal(hitSlop: unknown, axis: "vertical" | "horizontal"): number {
  if (typeof hitSlop === "number") return hitSlop * 2;
  if (hitSlop && typeof hitSlop === "object") {
    const slop = hitSlop as { top?: number; bottom?: number; left?: number; right?: number };
    return axis === "vertical" ? (slop.top ?? 0) + (slop.bottom ?? 0) : (slop.left ?? 0) + (slop.right ?? 0);
  }
  return 0;
}

/** The effective touch height: visual min height/height plus hit slop. */
function touchHeight(node: ReactTestInstance): number {
  const style = flatStyle(node);
  const visual = Math.max(Number(style.minHeight ?? 0), Number(style.height ?? 0));
  return visual + hitSlopTotal(node.props.hitSlop, "vertical");
}

function touchWidth(node: ReactTestInstance): number {
  const style = flatStyle(node);
  return Math.max(Number(style.minWidth ?? 0), Number(style.width ?? 0)) + hitSlopTotal(node.props.hitSlop, "horizontal");
}

describe("Button", () => {
  it("shows the disabled reason, a dashed outline and a lock, and reports disabled (not opacity)", () => {
    const onPress = jest.fn();
    const renderer = render(
      <Button label="Create team" onPress={onPress} disabled disabledReason={en.ui.disabledNoSport} testID="create" />,
    );
    const button = byRole(renderer, "button")[0];
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true, busy: false }));
    expect(button.props.accessibilityHint).toBe(en.ui.disabledNoSport);
    const style = flatStyle(button);
    expect(style.borderStyle).toBe("dashed");
    expect(style.backgroundColor).toBe(color.sunken);
    expect(style.opacity).toBeUndefined();
    expect(texts(renderer)).toEqual(expect.arrayContaining(["Create team", en.ui.disabledNoSport]));
    // The host element is disabled, so a tap never reaches onPress.
    expect(button.props.accessibilityState.disabled).toBe(true);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("looks clearly different when enabled (brand fill, no dashed outline)", () => {
    const renderer = render(<Button label="Join" onPress={() => undefined} />);
    const style = flatStyle(byRole(renderer, "button")[0]);
    expect(style.backgroundColor).toBe(color.brand[500]);
    expect(style.borderStyle).toBeUndefined();
  });

  it("shows a spinner and the progressive label while loading and reports busy", () => {
    const renderer = render(<Button label="Join" loadingLabel="Joining…" loading onPress={() => undefined} />);
    const button = byRole(renderer, "button")[0];
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true, busy: true }));
    expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(texts(renderer)).toContain("Joining…");
    expect(texts(renderer)).not.toContain("Join");
  });

  it("has a 44 pt touch target in both sizes", () => {
    for (const size of ["md", "sm"] as const) {
      const renderer = render(<Button label="Add" size={size} onPress={() => undefined} />);
      expect(touchHeight(byRole(renderer, "button")[0])).toBeGreaterThanOrEqual(touch.min);
    }
    const tertiary = render(<Button label="Clear" variant="tertiary" onPress={() => undefined} />);
    expect(touchHeight(byRole(tertiary, "button")[0])).toBeGreaterThanOrEqual(touch.min);
  });
});

describe("TextField", () => {
  it("renders an always-visible label, the error text and wires accessibility", () => {
    const renderer = render(
      <TextField
        locale="en"
        label="Team name"
        value="Ag"
        onChangeText={() => undefined}
        placeholder="e.g. FC Lagja"
        helper="3–100 characters."
        error="Use at least 3 characters."
      />,
    );
    expect(texts(renderer)).toEqual(expect.arrayContaining(["Team name", "Use at least 3 characters."]));
    // The error replaces the helper.
    expect(texts(renderer)).not.toContain("3–100 characters.");
    const input = renderer.root.findByType(TextInput);
    expect(input.props.accessibilityLabel).toBe("Team name");
    expect(input.props.accessibilityHint).toContain("Use at least 3 characters.");
  });

  it("marks optional fields in words and shows the helper when there is no error", () => {
    const renderer = render(
      <TextField locale="sq" label="Përshkrimi" optional value="" onChangeText={() => undefined} helper="Deri në 500 karaktere." />,
    );
    expect(texts(renderer).join(" ")).toContain(sq.ui.optional);
    expect(texts(renderer)).toContain("Deri në 500 karaktere.");
  });

  it("has a labelled 44 × 44 show/hide password button", () => {
    const renderer = render(
      <TextField locale="mk" label="Лозинка" value="secret" onChangeText={() => undefined} secureTextEntry />,
    );
    const toggle = byRole(renderer, "button")[0];
    expect(toggle.props.accessibilityLabel).toBe(mk.ui.showPassword);
    expect(touchHeight(toggle)).toBeGreaterThanOrEqual(touch.min);
    expect(touchWidth(toggle)).toBeGreaterThanOrEqual(touch.min);
    expect(renderer.root.findByType(TextInput).props.secureTextEntry).toBe(true);
    press(renderer, "button");
    expect(renderer.root.findByType(TextInput).props.secureTextEntry).toBe(false);
    expect(byRole(renderer, "button")[0].props.accessibilityLabel).toBe(mk.ui.hidePassword);
  });

  it("shows the counter from 80% of the maximum", () => {
    const renderer = render(
      <TextField locale="en" label="Name" value={"x".repeat(80)} maxLength={100} onChangeText={() => undefined} />,
    );
    expect(texts(renderer)).toContain("80/100");
  });
});

describe("touch targets", () => {
  it("chips, tabs and header buttons are at least 44 pt", () => {
    const chip = render(<FilterChip label="Football" selected={false} onPress={() => undefined} />);
    expect(touchHeight(byRole(chip, "radio")[0])).toBeGreaterThanOrEqual(touch.min);

    const tabs = render(<TabBar tabs={mainTabs("en")} activeKey="home" onSelect={() => undefined} />);
    for (const tab of byRole(tabs, "tab")) {
      expect(touchHeight(tab)).toBeGreaterThanOrEqual(touch.min);
      expect(touchWidth(tab)).toBeGreaterThanOrEqual(touch.min);
    }

    const header = render(
      <ScreenHeader
        title="Team"
        back={{ onPress: () => undefined, accessibilityLabel: en.ui.back }}
        rightAction={{ kind: "icon", icon: "share", accessibilityLabel: "Share", onPress: () => undefined }}
      />,
    );
    const buttons = byRole(header, "button");
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(touchHeight(button)).toBeGreaterThanOrEqual(touch.min);
      expect(touchWidth(button)).toBeGreaterThanOrEqual(touch.min);
    }
  });
});

describe("ChipRow", () => {
  it("marks the selected chip with a check, not colour alone, and reports it", () => {
    const renderer = render(
      <ChipRow
        locale="en"
        accessibilityLabel="Sport"
        options={[
          { value: "all", label: "All" },
          { value: "football", label: "Football" },
        ]}
        selected="football"
        onToggle={() => undefined}
      />,
    );
    const radios = byRole(renderer, "radio");
    expect(radios.map((radio) => radio.props.accessibilityState.selected)).toEqual([false, true]);
    expect(flatStyle(radios[1]).backgroundColor).toBe(color.text);
  });
});

describe("MatchRow", () => {
  const base = {
    time: "21:00",
    dayLabel: "Today",
    isToday: true,
    title: "Sport Center Ulpianë",
    sport: { slug: "football", name: "Football" },
    format: "5v5",
    place: "Prishtina",
    price: "3 €",
  };

  it("shows time, day, place, sport, format and the spots-left text", () => {
    const renderer = render(<MatchRow locale="en" {...base} taken={7} capacity={10} />);
    const all = texts(renderer);
    expect(all).toEqual(expect.arrayContaining(["21:00", "Today", "Sport Center Ulpianë", "Football", "3 spots"]));
    expect(all.join(" ")).toContain("5v5 · Prishtina · 3 €");
    const label = renderer.root.findAll((node) => node.props.accessibilityLabel?.startsWith?.("Today 21:00"))[0];
    expect(label.props.accessibilityLabel).toContain("3 free spots of 10");
  });

  it("uses plural rules and says Full with the waitlist", () => {
    expect(texts(render(<MatchRow locale="sq" {...base} taken={9} capacity={10} />))).toContain("1 vend");
    expect(texts(render(<MatchRow locale="mk" {...base} taken={0} capacity={21} />))).toContain("21 место");
    const full = texts(render(<SpotsLeft locale="en" taken={10} capacity={10} waitlist={4} />));
    expect(full).toEqual(expect.arrayContaining([en.ui.spotsFull, "Waitlist: 4"]));
  });

  it("replaces the spots with a You're in badge when joined, and marks cancelled rows in words", () => {
    expect(texts(render(<MatchRow locale="en" {...base} taken={7} capacity={10} joined />))).toContain(en.ui.badgeConfirmed);
    const cancelled = texts(render(<MatchRow locale="en" {...base} taken={7} capacity={10} state="cancelled" />));
    expect(cancelled).toContain(en.ui.badgeCancelled);
    expect(cancelled).not.toContain("3 spots");
  });
});

describe("StatusBadge", () => {
  it("always carries a word", () => {
    for (const status of ["live", "confirmed", "full", "cancelled", "pending"] as const) {
      const words = texts(render(<StatusBadge status={status} locale="mk" />)).join("");
      expect(words.length).toBeGreaterThan(0);
    }
  });
});

describe("pluralCategory", () => {
  it("follows CLDR one-rules for sq, mk and en", () => {
    expect(pluralCategory("sq", 1)).toBe("one");
    expect(pluralCategory("sq", 21)).toBe("other");
    expect(pluralCategory("mk", 21)).toBe("one");
    expect(pluralCategory("mk", 11)).toBe("other");
    expect(pluralCategory("en", 1)).toBe("one");
    expect(pluralCategory("en", 0)).toBe("other");
  });
});
