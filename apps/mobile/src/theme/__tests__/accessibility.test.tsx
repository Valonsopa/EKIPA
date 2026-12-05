/**
 * Accessibility audit tests (docs/design/accessibility-audit.md). They render the design-system components and
 * real screens with react-test-renderer and assert, for every interactive element:
 *   - it has an accessible name (accessibilityLabel, or visible text inside it),
 *   - it has an accessibilityRole,
 *   - its touch target is at least 44 x 44 pt (size + hitSlop),
 *   - a Pressable is never the parent of another interactive element (VoiceOver and TalkBack would hide the child).
 * Plus static checks on the source: no raw Touchable, decorative icons hidden, reduced motion respected.
 */
import fs from "node:fs";
import path from "node:path";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import type { ReactElement } from "react";
import { AccessibilityInfo, Modal, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { HomeScreen } from "../../home/HomeScreen";
import { Checkbox } from "../../auth/AuthScreen";
import { BracketView } from "../../tournaments/BracketView";
import { groupFixtures, knockoutFixtures } from "../../tournaments/__fixtures__/tournamentData";
import {
  Banner,
  Button,
  ChipRow,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  ListRow,
  MatchRow,
  OverflowButton,
  PickerDialog,
  PlayerRow,
  RowGroup,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  TabBar,
  TeamRow,
  TextField,
  ToastProvider,
  VenueRow,
  mainTabs,
  touch,
  typeScale,
  useToast,
} from "..";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({ ...jest.requireActual("../../api"), listMatches: jest.fn(async () => []) }));

const en = getCopy("en");
const mounted: ReactTestRenderer[] = [];

afterEach(() => {
  act(() => {
    for (const renderer of mounted.splice(0)) renderer.unmount();
  });
  jest.restoreAllMocks();
});

async function render(element: ReactElement): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<SafeAreaProvider>{element}</SafeAreaProvider>);
  });
  if (!renderer) throw new Error("did not render");
  mounted.push(renderer);
  return renderer;
}

// ---------------------------------------------------------------------------------------------------------------------
// The audit helpers
// ---------------------------------------------------------------------------------------------------------------------

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

/** The visible, non-decorative text inside a node (icon glyphs are hidden from screen readers and ignored). */
function visibleText(node: ReactTestInstance): string {
  return node
    .findAllByType(Text)
    .filter((text) => text.props.accessibilityElementsHidden !== true)
    .map(flatten)
    .join(" ")
    .trim();
}

type Sizes = { width: number; height: number };

function styleOf(node: ReactTestInstance): Record<string, unknown> {
  const raw = node.props.style;
  const resolved = typeof raw === "function" ? raw({ pressed: false }) : raw;
  return (StyleSheet.flatten(resolved) ?? {}) as Record<string, unknown>;
}

function slop(hitSlop: unknown): { x: number; y: number } {
  if (typeof hitSlop === "number") return { x: hitSlop * 2, y: hitSlop * 2 };
  if (hitSlop && typeof hitSlop === "object") {
    const h = hitSlop as { top?: number; bottom?: number; left?: number; right?: number };
    return { x: (h.left ?? 0) + (h.right ?? 0), y: (h.top ?? 0) + (h.bottom ?? 0) };
  }
  return { x: 0, y: 0 };
}

/**
 * The guaranteed touch size of a Pressable: its explicit height / minHeight (or vertical padding around at least
 * one 20 pt line) plus hitSlop. Width is only checked when the control has an explicit width / minWidth, because
 * flexible and full-width controls are wider than 44 pt by layout.
 */
function touchSize(node: ReactTestInstance): Partial<Sizes> {
  const style = styleOf(node);
  const num = (key: string) => (typeof style[key] === "number" ? (style[key] as number) : 0);
  const padded = num("paddingVertical") > 0 ? num("paddingVertical") * 2 + 20 : 0;
  const height = Math.max(num("height"), num("minHeight"), padded);
  const width = Math.max(num("width"), num("minWidth"));
  const extra = slop(node.props.hitSlop);
  return { height: height + extra.y, ...(width > 0 ? { width: width + extra.x } : {}) };
}

const INTERACTIVE_ROLES = new Set(["button", "link", "tab", "radio", "checkbox", "switch"]);

/** react-test-renderer wraps Pressable, so `node.type === Pressable` is false: match it by name. */
function isPressable(node: ReactTestInstance): boolean {
  const type = node.type as unknown as { displayName?: string; name?: string } | string;
  return typeof type !== "string" && (type.displayName ?? type.name) === "Pressable";
}

function pressables(root: ReactTestInstance): ReactTestInstance[] {
  return root.findAll(isPressable);
}

function interactive(renderer: ReactTestRenderer): ReactTestInstance[] {
  // Backdrops that are hidden from screen readers (the dialog scrim) are not controls.
  return pressables(renderer.root).filter((node) => node.props.accessible !== false);
}

type Finding = string;

function audit(renderer: ReactTestRenderer, options: { sizeExempt?: (node: ReactTestInstance) => boolean } = {}): Finding[] {
  const findings: Finding[] = [];
  for (const node of interactive(renderer)) {
    const role = node.props.accessibilityRole as string | undefined;
    const name = (node.props.accessibilityLabel as string | undefined) || visibleText(node);
    const id = node.props.testID ?? name ?? "(unnamed)";
    if (!role || !INTERACTIVE_ROLES.has(role)) {
      // A Pressable with no role is only acceptable as the dismiss area of a toast (its text is the message).
      if (node.props.testID !== "toast-body") findings.push(`${id}: no interactive accessibilityRole`);
    }
    if (!name) findings.push(`${id}: no accessible name`);
    if (!options.sizeExempt?.(node)) {
      const size = touchSize(node);
      if ((size.height ?? 0) < touch.min) findings.push(`${id}: touch height ${size.height} < ${touch.min}`);
      if (size.width !== undefined && size.width < touch.min) findings.push(`${id}: touch width ${size.width} < ${touch.min}`);
    }
    // An accessible parent hides its children from screen readers: no interactive element may sit inside another.
    const nested = pressables(node).filter((child) => child !== node && child.props.accessible !== false);
    if (nested.length > 0) findings.push(`${id}: contains ${nested.length} nested Pressable(s)`);
  }
  for (const input of renderer.root.findAllByType(TextInput)) {
    if (!input.props.accessibilityLabel) findings.push(`TextInput ${input.props.testID ?? ""}: no accessibilityLabel`);
  }
  return findings;
}

// ---------------------------------------------------------------------------------------------------------------------
// Component showcase
// ---------------------------------------------------------------------------------------------------------------------

const sport = { slug: "football", name: "Football" };
const noop = () => undefined;

function Toaster() {
  const toast = useToast();
  return <Button label="Show" onPress={() => toast.show("Saved", { action: { label: "Undo", onPress: noop } })} />;
}

describe("touch targets, names and roles", () => {
  it("buttons: every variant and size, disabled with a reason and a link, loading", async () => {
    const renderer = await render(
      <View>
        {(["primary", "secondary", "tertiary", "destructive", "destructiveSecondary"] as const).map((variant) => (
          <View key={variant}>
            <Button variant={variant} label={`${variant} md`} onPress={noop} />
            <Button variant={variant} size="sm" fullWidth={false} label={`${variant} sm`} onPress={noop} />
          </View>
        ))}
        <Button label="Join" onPress={noop} disabled disabledReason={en.ui.disabledNoSport} disabledReasonAction={{ label: "Add sport", onPress: noop }} />
        <Button label="Join" onPress={noop} loading loadingLabel="Joining" />
      </View>,
    );
    expect(audit(renderer)).toEqual([]);
    // The reason is the screen reader hint of the disabled button, and its link is its own 44 pt target.
    const disabled = pressables(renderer.root).filter((n) => n.props.accessibilityState?.disabled === true && n.props.accessibilityHint);
    expect(disabled.length).toBeGreaterThan(0);
    expect(pressables(renderer.root).filter((n) => n.props.accessibilityRole === "link")).toHaveLength(1);
  });

  it("chips, segmented control, tab bar and header controls", async () => {
    const renderer = await render(
      <View>
        <ChipRow
          options={[
            { value: "a", label: "5v5" },
            { value: "b", label: "7v7" },
          ]}
          selected="a"
          onToggle={noop}
          accessibilityLabel="Format"
          locale="en"
        />
        <SegmentedControl
          segments={[
            { value: "x", label: "Today" },
            { value: "y", label: "Tomorrow" },
          ]}
          value="x"
          onChange={noop}
          accessibilityLabel="When"
        />
        <TabBar tabs={mainTabs("en")} activeKey="home" onSelect={noop} />
        <ScreenHeader title="Matches" back={{ onPress: noop, accessibilityLabel: "Back to Home" }} rightAction={{ kind: "text", label: "Create", onPress: noop }} />
        <ScreenHeader title="Home" onTitlePress={{ onPress: noop, accessibilityLabel: "Change city" }} rightAction={{ kind: "icon", icon: "share", accessibilityLabel: "Share", onPress: noop }} />
        <SectionHeader title="Tonight" action={{ label: "All (12)", onPress: noop }} />
      </View>,
    );
    expect(audit(renderer)).toEqual([]);
  });

  it("tab bar: each tab is a labelled 'tab' with its selected state, in a tablist", async () => {
    const renderer = await render(<TabBar tabs={mainTabs("en")} activeKey="matches" onSelect={noop} />);
    const tabs = pressables(renderer.root);
    expect(tabs.map((tab) => tab.props.accessibilityLabel)).toEqual([en.ui.tabHome, en.ui.tabMatches, en.ui.tabTeams, en.ui.tabSearch, en.ui.tabProfile]);
    expect(tabs.map((tab) => tab.props.accessibilityState.selected)).toEqual([false, true, false, false, false]);
    expect(renderer.root.findAll((n) => n.props.accessibilityRole === "tablist").length).toBeGreaterThan(0);
  });

  it("form controls: password toggle, banner close and action, checkbox with an error", async () => {
    const renderer = await render(
      <View>
        <TextField label="Password" locale="en" value="" onChangeText={noop} secureTextEntry error="Too short" />
        <Banner tone="error" locale="en" message="Could not save" action={{ label: "Try again", onPress: noop }} onDismiss={noop} />
        <Checkbox label="I am 16 or older" checked={false} onToggle={noop} error="Confirm your age" />
      </View>,
    );
    expect(audit(renderer)).toEqual([]);
    const toggle = pressables(renderer.root).filter((n) => n.props.accessibilityLabel === en.ui.showPassword);
    expect(toggle).toHaveLength(1);
  });

  it("rows: trailing buttons, overflow buttons and links are siblings of the row text, not children of it", async () => {
    const renderer = await render(
      <RowGroup>
        <ListRow title="Besa" subtitle="@besa" onPress={noop} trailing={<Button size="sm" variant="secondary" fullWidth={false} label="Accept" onPress={noop} />} />
        <ListRow title="Static" accessibilityLabel="Static, label" trailing={<Button size="sm" variant="tertiary" fullWidth={false} label="Decline" onPress={noop} />} />
        <PlayerRow locale="en" displayName="Ardi" username="ardi" onPress={noop} onMore={noop} />
        <TeamRow locale="en" name="FC Lagja" sport={sport} memberCount={7} capacity={12} status="verified" onPress={noop} onMore={noop} />
        <VenueRow
          locale="en"
          name="Sports Hall"
          area="Ulpiane"
          matchesToday={3}
          onMatchesTodayPress={noop}
          onPress={noop}
          action={<Button size="sm" variant="tertiary" fullWidth={false} label="Create a match here" onPress={noop} />}
        />
        <MatchRow locale="en" time="21:00" dayLabel="Today" title="Five-a-side" sport={sport} taken={7} capacity={10} onPress={noop} />
      </RowGroup>,
    );
    expect(audit(renderer)).toEqual([]);
    // The overflow buttons say whose row they belong to.
    const labels = pressables(renderer.root).map((n) => n.props.accessibilityLabel);
    expect(labels).toEqual(expect.arrayContaining([`${en.ui.moreActions}, Ardi`, `${en.ui.moreActions}, FC Lagja`]));
  });

  it("overflow button is 44 x 44", async () => {
    const renderer = await render(<OverflowButton accessibilityLabel="More" onPress={noop} />);
    expect(audit(renderer)).toEqual([]);
    expect(touchSize(pressables(renderer.root)[0])).toEqual({ height: 44, width: 44 });
  });

  it("toast: announces, the action stays reachable (not nested in the dismiss area)", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(noop);
    const renderer = await render(
      <ToastProvider>
        <Toaster />
      </ToastProvider>,
    );
    await act(async () => {
      pressables(renderer.root)[0].props.onPress();
    });
    expect(announce).toHaveBeenCalledWith("Saved");
    expect(audit(renderer)).toEqual([]);
    expect(renderer.root.findAll((n) => n.props.accessibilityRole === "alert").length).toBeGreaterThan(0);
  });

  it("states: empty and error states have a heading / alert and reachable actions", async () => {
    const renderer = await render(
      <View>
        <EmptyState title="Nothing yet" body="Create a match." action={{ label: "Create", onPress: noop }} secondaryAction={{ label: "Clear", onPress: noop }} />
        <ErrorState locale="en" onRetry={noop} />
      </View>,
    );
    expect(audit(renderer)).toEqual([]);
    expect(renderer.root.findAll((n) => n.props.accessibilityRole === "header").length).toBeGreaterThan(0);
    expect(renderer.root.findAll((n) => n.props.accessibilityRole === "alert").length).toBeGreaterThan(0);
  });

  it("dialogs: modal, titled by a header, scrollable at large text, buttons named", async () => {
    const confirm = await render(
      <ConfirmDialog visible title="Cancel game?" body="This cannot be undone." confirmLabel="Cancel game" cancelLabel="Keep game" onConfirm={noop} onCancel={noop} destructive />,
    );
    expect(audit(confirm)).toEqual([]);
    expect(confirm.root.findAll((n) => n.props.accessibilityViewIsModal === true).length).toBeGreaterThan(0);
    expect(confirm.root.findAllByType(Text).filter((n) => n.props.accessibilityRole === "header").map(flatten)).toEqual(["Cancel game?"]);
    expect(confirm.root.findAllByType(ScrollView).length).toBeGreaterThan(0);

    const picker = await render(
      <PickerDialog
        visible
        title="City"
        options={[
          { value: "a", label: "Tirana" },
          { value: "b", label: "Skopje", detail: "North Macedonia" },
        ]}
        selected="a"
        onSelect={noop}
        onClose={noop}
        closeLabel="Close"
      />,
    );
    expect(audit(picker)).toEqual([]);
    const radios = pressables(picker.root).filter((n) => n.props.accessibilityRole === "radio");
    expect(radios.map((r) => r.props.accessibilityState.selected)).toEqual([true, false]);
  });

  it("bracket: each fixture is one spoken sentence with the winner and status", async () => {
    const renderer = await render(<BracketView locale="en" fixtures={[...groupFixtures, ...knockoutFixtures]} onSelectFixture={noop} />);
    expect(audit(renderer)).toEqual([]);
    const played = renderer.root.findByProps({ testID: "bracket-fixture-1-2" });
    expect(played.props.accessibilityLabel).toBe(`Delta, Echo, 1 – 3, Echo, ${getCopy("en").fixtureStatusCompleted}`);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Real screens
// ---------------------------------------------------------------------------------------------------------------------

describe("screens", () => {
  it("Home passes the audit with a next match and tonight's games", async () => {
    const listMatches = api.listMatches as jest.MockedFunction<typeof api.listMatches>;
    listMatches.mockResolvedValue([
      {
        id: "m1",
        ownerId: "o",
        ownerUsername: "besa",
        ownerDisplayName: "Besa",
        activitySlug: "football",
        title: "Five-a-side",
        description: null,
        startAt: new Date(Date.now() + 3_600_000).toISOString(),
        endAt: new Date(Date.now() + 7_200_000).toISOString(),
        maxPlayers: 10,
        participantCount: 7,
        availableSpots: 3,
        status: "OPEN",
        viewerStatus: "NONE",
        offerExpiresAt: null,
        resultText: null,
        resultSubmittedAt: null,
        createdAt: "2026-12-01T10:00:00Z",
        city: "Skopje",
        place: "City park",
        format: "5v5",
      },
    ]);
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<HomeScreen onChooseCity={noop} />, fakeApp()));
    });
    if (!renderer) throw new Error("Home did not render");
    mounted.push(renderer);
    expect(audit(renderer)).toEqual([]);
    // The screen title is a header for screen reader heading navigation.
    expect(renderer.root.findAll((n) => n.props.accessibilityRole === "header").length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Text scaling, motion and source rules
// ---------------------------------------------------------------------------------------------------------------------

describe("text size", () => {
  /** Text in a fixed-size container (a score block, a tab, a badge) may be capped; everything else must reach 200%. */
  const FIXED_CONTAINER_VARIANTS = new Set([
    "score",
    "kitNumber",
    "time",
    "scoreCompact",
    "wordmark",
    "crestInitials",
    "avatarInitials",
    "badge",
    "dayLabel",
    "tab",
    "tabSelected",
  ]);

  it.each(Object.entries(typeScale))("%s: wrapping text scales to 200%%, fixed-container text is on the allowlist", (name, step) => {
    if (FIXED_CONTAINER_VARIANTS.has(name)) {
      expect(step.maxFontSizeMultiplier).toBeGreaterThanOrEqual(1.2);
    } else {
      expect(step.maxFontSizeMultiplier === 0 || step.maxFontSizeMultiplier >= 2).toBe(true);
    }
  });

  it("every capped variant that is not in a fixed container is a bug: the allowlist covers all capped steps", () => {
    const capped = Object.entries(typeScale)
      .filter(([, step]) => step.maxFontSizeMultiplier > 0 && step.maxFontSizeMultiplier < 2)
      .map(([name]) => name);
    expect(capped.filter((name) => !FIXED_CONTAINER_VARIANTS.has(name))).toEqual([]);
  });
});

describe("reduced motion", () => {
  it("dialogs do not animate when 'Reduce motion' is on", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    const renderer = await render(
      <ConfirmDialog visible title="Remove?" body="Body" confirmLabel="Remove" cancelLabel="Keep" onConfirm={noop} onCancel={noop} />,
    );
    expect(renderer.root.findByType(Modal).props.animationType).toBe("none");
  });
});

describe("source rules", () => {
  const root = path.join(__dirname, "..", "..");

  function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === "__tests__" || entry.name === "__fixtures__" || entry.name === "testing" ? [] : sourceFiles(full);
      return /\.tsx$/.test(entry.name) ? [full] : [];
    });
  }

  /** The text of every opening tag `<Name ...>` in a file (attributes may contain braces and arrows). */
  function openingTags(source: string, name: string): string[] {
    const tags: string[] = [];
    const start = new RegExp(`<${name}(?=[\\s>/])`, "g");
    let match: RegExpExecArray | null;
    while ((match = start.exec(source))) {
      let depth = 0;
      let i = match.index;
      for (; i < source.length; i += 1) {
        const ch = source[i];
        if (ch === "{") depth += 1;
        else if (ch === "}") depth -= 1;
        else if (ch === ">" && depth === 0 && source[i - 1] !== "=") break;
      }
      tags.push(source.slice(match.index, i + 1));
    }
    return tags;
  }

  const files = sourceFiles(root).map((file) => ({ file: path.relative(root, file), source: fs.readFileSync(file, "utf8") }));

  it("never uses Touchable* (no role, no pressed state): use Pressable with a role", () => {
    expect(files.filter(({ source }) => /<Touchable(Opacity|Highlight|WithoutFeedback)/.test(source)).map(({ file }) => file)).toEqual([]);
  });

  it("every Pressable declares an accessibilityRole", () => {
    const missing = files.flatMap(({ file, source }) =>
      openingTags(source, "Pressable")
        .filter((tag) => !/accessibilityRole=/.test(tag))
        // Dialog scrims are hidden from screen readers (the dialog has its own close button).
        .filter((tag) => !/accessible=\{false\}/.test(tag))
        // The toast's dismiss area is the one role-less Pressable: its text is the message.
        .filter((tag) => !tag.includes('testID="toast-body"'))
        .map((tag) => `${file}: ${tag.slice(0, 80).replace(/\s+/g, " ")}`),
    );
    expect(missing).toEqual([]);
  });

  it("every Image is hidden from screen readers or labelled", () => {
    const bad = files.flatMap(({ file, source }) =>
      openingTags(source, "Image")
        .filter((tag) => !/accessibilityLabel=|accessible=\{false\}/.test(tag))
        .map(() => file),
    );
    // Images sit inside a wrapper that is `accessible={false}` + `no-hide-descendants` (Avatar, VenueRow thumb).
    const wrappers = files.filter(({ file }) => file.endsWith("rows.tsx"));
    expect(bad.every((file) => wrappers.some((wrapper) => wrapper.file === file))).toBe(true);
    for (const { source } of wrappers) expect(source).toContain('importantForAccessibility="no-hide-descendants"');
  });

  it("never forces allowFontScaling off", () => {
    expect(files.filter(({ source }) => /allowFontScaling=\{false\}/.test(source)).map(({ file }) => file)).toEqual([]);
  });

  it("looping or moving animations read the reduced-motion setting", () => {
    const animated = files.filter(({ source }) => /Animated\.(loop|timing|spring)\(/.test(source));
    // Every file that animates must use a reduced-motion-aware hook (motion.ts) or read the setting itself.
    const unsafe = animated.filter(({ source }) => !/useReducedMotion|usePressScale|useOpacityLoop|isReduceMotionEnabled/.test(source));
    expect(unsafe.map(({ file }) => file)).toEqual([]);
  });

  it("icons are decorative unless they carry a label", () => {
    const icon = files.find(({ file }) => file === path.join("theme", "ui", "Icon.tsx"));
    expect(icon?.source).toContain("accessibilityElementsHidden={decorative}");
    expect(icon?.source).toContain('importantForAccessibility={decorative ? "no-hide-descendants" : "yes"}');
  });
});
