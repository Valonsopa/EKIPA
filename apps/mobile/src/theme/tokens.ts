/**
 * EKIPA design tokens: the one source of truth for colour, type, spacing, radius, elevation and motion.
 *
 * Spec: docs/design/brand-and-ui.md (binding). This is the ONLY file in apps/mobile that may contain hex
 * colour values. Screens and components import from here (or from "src/theme"), never hard-code values.
 *
 * Light ("paper") is the only scheme that ships. `darkColor` is defined for v1.1 (spec 2.6) and is not wired up.
 */
import { Easing, type TextStyle } from "react-native";

// ---------------------------------------------------------------------------------------------------------------------
// Colour (spec 2.2 – 2.4)
// ---------------------------------------------------------------------------------------------------------------------

/** Warm grey neutrals ("paper and ink"), spec 2.3. Prefer the semantic names in `color`. */
export const neutral = {
  0: "#FFFFFF",
  50: "#F5F3EE",
  100: "#EBE8E1",
  200: "#D6D1C6",
  300: "#B4AEA3",
  400: "#857E72",
  500: "#635E54",
  700: "#4A463E",
  800: "#2B2822",
  900: "#17150F",
} as const;

/** Bib orange, spec 2.2. `500` is a fill (never text on light); `700` is the brand text colour. */
export const brand = {
  50: "#FFF0E8",
  100: "#FFE1D3",
  500: "#F2541B",
  600: "#E04C16",
  700: "#B23A0C",
  800: "#9C330A",
} as const;

export const color = {
  /** Screen background ("paper") and the opaque header. */
  bg: neutral[50],
  /** Rows, inputs, tab bar, dialogs. */
  surface: neutral[0],
  /** Skeletons, disabled fill, segmented track, avatar/crest fallback, sport tag. */
  sunken: neutral[100],
  /** Hairlines between rows. Decorative only, never the only boundary of a control. */
  divider: neutral[200],
  /** Every interactive boundary: inputs, chips, secondary outlines, disabled dashed border. */
  borderStrong: neutral[400],
  /** Focus ring (2 px). */
  focus: brand[500],

  text: neutral[900],
  textSecondary: neutral[700],
  textTertiary: neutral[500],
  /** Disabled text stays legible on purpose (on `sunken`). */
  textDisabled: neutral[500],
  textInverse: neutral[0],
  textLink: brand[700],

  brand,
  /** Text and icons on brand.500 / brand.600. Never white on orange (3.47:1). */
  onBrand: neutral[900],
  /** Pressed fill for ink (selected chip) surfaces. */
  inkPressed: neutral[800],
  /** Inactive slot squares and the free part of the long spots bar. */
  neutral300: neutral[300],

  status: {
    open: { fg: "#1C6B34", tint: "#E2F0E5", dot: "#238443" },
    almostFull: { fg: "#7A4E00", tint: "#FBEFD0", dot: "#A36F00" },
    full: { fg: neutral[700], tint: neutral[100], dot: neutral[400] },
    live: { fill: "#C21F1A", on: neutral[0] },
    confirmed: { fill: "#1C6B34", on: neutral[0] },
    cancelled: { fg: neutral[500], tint: neutral[100] },
    error: { fg: "#B3261E", tint: "#FBE6E4", fill: "#B3261E", fillPressed: "#8F1E18", on: neutral[0] },
    warning: { fg: "#7A4E00", tint: "#FBEFD0" },
    success: { fg: "#1C6B34", tint: "#E2F0E5" },
    info: { fg: "#1D5A9E", tint: "#E3ECF7" },
  },

  /** Behind dialogs and sheets. */
  scrim: "rgba(23,21,15,0.48)",
  /** Used only for elevation level 2 shadows. */
  shadow: neutral[900],
  /** Fully transparent (edge fades, pressed reset). */
  transparent: "transparent",
  /** QR codes must be pure black modules on white for every scanner. */
  qr: { dark: "#000000", light: "#FFFFFF" },
} as const;

/** Dark scheme (spec 2.6). Defined for v1.1 so it becomes a token swap; NOT shipped and NOT wired up. */
export const darkColor = {
  bg: "#121110",
  surface: "#1B1A18",
  sunken: "#0C0B0A",
  divider: "#2E2C29",
  borderStrong: "#6E6960",
  text: "#F3F1EC",
  textSecondary: "#BDB8AE",
  textTertiary: "#9A958B",
  textLink: "#FF7A45",
  brandFill: brand[500],
  onBrand: neutral[900],
} as const;

/** Text colour names that `AppText` accepts via its `color` prop. */
export const textColor = {
  text: color.text,
  textSecondary: color.textSecondary,
  textTertiary: color.textTertiary,
  textDisabled: color.textDisabled,
  textInverse: color.textInverse,
  textLink: color.textLink,
  onBrand: color.onBrand,
  brandStrong: brand[800],
  error: color.status.error.fg,
  warning: color.status.warning.fg,
  success: color.status.success.fg,
  info: color.status.info.fg,
  open: color.status.open.fg,
  almostFull: color.status.almostFull.fg,
  full: color.status.full.fg,
} as const;
export type TextColorName = keyof typeof textColor;

/** The four tones banners, inline messages and toasts use. */
export type Tone = "error" | "warning" | "success" | "info";

// ---------------------------------------------------------------------------------------------------------------------
// Typography (spec 3)
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Family per weight. With custom fonts, pick the weight by family name and NEVER set `fontWeight`
 * (Android otherwise falls back to the system font or a faux bold). The names match the keys passed to
 * `useFonts` in src/theme/fonts.ts, which are the export names of the @expo-google-fonts packages.
 */
export const fontFamily = {
  display600: "FiraSansExtraCondensed_600SemiBold",
  display700: "FiraSansExtraCondensed_700Bold",
  text400: "IBMPlexSans_400Regular",
  text500: "IBMPlexSans_500Medium",
  text600: "IBMPlexSans_600SemiBold",
} as const;
export type FontFamilyKey = keyof typeof fontFamily;

/** System-font weight used for each family when the custom fonts failed to load (never blocks the app). */
export const fallbackWeight: Record<FontFamilyKey, TextStyle["fontWeight"]> = {
  display600: "600",
  display700: "700",
  text400: "400",
  text500: "500",
  text600: "600",
};

export type TypeStep = {
  family: FontFamilyKey;
  size: number;
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  /** `maxFontSizeMultiplier`; 0 means "no cap" (the text wraps and the layout grows). */
  maxFontSizeMultiplier: number;
  tabularNums: boolean;
};

function step(
  family: FontFamilyKey,
  size: number,
  lineHeight: number,
  letterSpacing: number,
  maxFontSizeMultiplier: number,
  options: { uppercase?: boolean; tabularNums?: boolean } = {},
): TypeStep {
  return {
    family,
    size,
    lineHeight,
    letterSpacing,
    maxFontSizeMultiplier,
    uppercase: options.uppercase ?? false,
    tabularNums: options.tabularNums ?? false,
  };
}

/**
 * Cap for text that wraps and whose container grows (titles, buttons, labels). WCAG 1.4.4 needs text to reach
 * 200%, so these are capped at 2.0 (the OS maximum most users pick). Only text in fixed-size containers
 * (score, kit number, crest, badge, day label, tab label, time column) keeps a lower cap.
 */
const WRAPPING_CAP = 2;

/** Type scale, spec 3.2. Sizes in pt. Uppercase is applied with textTransform; i18n stores sentence case. */
export const typeScale = {
  score: step("display700", 56, 56, 0, 1.2, { tabularNums: true }),
  kitNumber: step("display700", 32, 32, 0, 1.2, { tabularNums: true }),
  // 35, not 34: Ë Ç Ќ Ѓ need line-height >= 1.15 x size (spec 3.5); 34 / 30 = 1.13 clips them on Android.
  title: step("display700", 30, 35, 0.2, WRAPPING_CAP),
  headline: step("display600", 24, 28, 0.2, WRAPPING_CAP),
  time: step("display700", 22, 24, 0, 1.4, { tabularNums: true }),
  /** Compact scoreboard score (display700 22, tabular), spec 6.10. */
  scoreCompact: step("display700", 22, 26, 0, 1.4, { tabularNums: true }),
  /** Wordmark "EKIPA": welcome, sign-in and splash only (spec 6.1). */
  wordmark: step("display700", 22, 26, 1.5, 1.4, { uppercase: true }),
  sectionLabel: step("display600", 15, 20, 0.8, WRAPPING_CAP, { uppercase: true }),
  /** Scoreboard team short name, spec 6.10. */
  teamShort: step("display600", 16, 20, 0.6, WRAPPING_CAP, { uppercase: true }),
  /** Team crest initials (display700 18), spec 6.6. */
  crestInitials: step("display700", 18, 22, 0, 1.2, { uppercase: true }),
  /** Avatar initials fallback (display600 16), spec 6.6. */
  avatarInitials: step("display600", 16, 20, 0, 1.2, { uppercase: true }),
  rowTitle: step("text600", 16, 22, 0, 0),
  bodyLarge: step("text400", 16, 22, 0, 0),
  body: step("text400", 15, 22, 0, 0),
  bodyStrong: step("text600", 15, 22, 0, 0),
  button: step("text600", 16, 20, 0, WRAPPING_CAP),
  label: step("text500", 14, 20, 0, WRAPPING_CAP),
  /** Spots-left count (text600 14, tabular), spec 6.8. */
  labelStrong: step("text600", 14, 20, 0, WRAPPING_CAP, { tabularNums: true }),
  caption: step("text400", 13, 18, 0.1, 0),
  badge: step("display600", 13, 16, 0.6, 1.4, { uppercase: true }),
  dayLabel: step("display600", 12, 14, 0.8, 1.4, { uppercase: true }),
  tab: step("text500", 11, 14, 0.1, 1.3),
  tabSelected: step("text600", 11, 14, 0.1, 1.3),
} as const satisfies Record<string, TypeStep>;
export type TypeVariant = keyof typeof typeScale;

/** At or above this font scale rows stack, dialog buttons stack and chip rows wrap (spec 3.2). */
export const LARGE_FONT_SCALE = 1.5;

/**
 * The React Native text style for a type step. `fontsLoaded=false` falls back to the system font with a
 * matching `fontWeight`, so a failed font download never blocks or breaks the app.
 */
export function textStyle(variant: TypeVariant, fontsLoaded = true): TextStyle {
  const s: TypeStep = typeScale[variant];
  return {
    fontSize: s.size,
    lineHeight: s.lineHeight,
    letterSpacing: s.letterSpacing,
    ...(fontsLoaded ? { fontFamily: fontFamily[s.family] } : { fontWeight: fallbackWeight[s.family] }),
    ...(s.uppercase ? { textTransform: "uppercase" as const } : null),
    ...(s.tabularNums ? { fontVariant: ["tabular-nums" as const] } : null),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Spacing, layout and safe areas (spec 4)
// ---------------------------------------------------------------------------------------------------------------------

/** 4-pt scale. Only use these values (2 is the only sub-4 exception, `hairGap`). */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;
export type SpaceStep = keyof typeof space;

export const layout = {
  /** Screen side padding at widths up to 414. */
  screenPadding: space[4],
  /** Screen side padding at 428 and above. */
  screenPaddingWide: space[5],
  /** Width from which `screenPaddingWide` applies. */
  wideBreakpoint: 428,
  /** Header content row height; total header height is insets.top + 52. */
  headerHeight: 52,
  /** Tab bar content height; total is 56 + max(insets.bottom, 8). */
  tabBarHeight: 56,
  tabBarMinBottomPadding: space[2],
  /** Extra space under a sticky bottom action on sub-screens: insets.bottom + 12. */
  stickyActionBottomGap: space[3],
  /** Row minimum heights (spec 6.6). */
  rowMinHeight: 68,
  rowMinHeightSingle: 56,
  /** Divider insets for rows (16, or 72 for rows with a 40 pt avatar or crest). */
  dividerInset: space[4],
  dividerInsetAvatar: 72,
  /** Fixed left column of MatchRow and minimum right column. */
  matchTimeColumn: 56,
  matchSpotsColumn: 72,
  /** Bracket round column width (tournament bracket scrolls horizontally). */
  bracketRoundWidth: 190,
  avatar: 40,
  venueThumb: 56,
  /** Dialog: width = screen - 32, max 400. */
  dialogMaxWidth: 400,
  dialogMargin: space[4],
  /** Below this window width rows use the stacked layout. */
  narrowWidth: 360,
  /** Right-edge fade width on horizontal chip rows. */
  chipFadeWidth: space[6],
  /** Only delay before a skeleton shows (avoids flashes). */
  skeletonDelayMs: 300,
} as const;

/** Spec 4.3 rule 6: keep this bottom-right area above the tab bar or bottom inset free of small controls. */
export const devMenuZone = { width: 72, height: 72 } as const;

/** Minimum touch target for every interactive element. */
export const touch = { min: 44 } as const;

/** `hitSlop` that grows a visual of `visualSize` to the 44 pt minimum. */
export function hitSlopFor(visualSize: number): number {
  return Math.max(0, Math.ceil((touch.min - visualSize) / 2));
}

/** Control sizes (spec 6.2 – 6.5). */
export const control = {
  buttonHeight: 48,
  buttonHeightSmall: 40,
  inputHeight: 48,
  inputMultilineMin: 96,
  inputMultilineMax: 160,
  chipHeight: 36,
  segmentedHeight: 40,
  badgeHeight: 22,
  sportTagHeight: 22,
  iconButton: 44,
  borderWidth: 1,
  outlineWidth: 1.5,
  focusWidth: 2,
  slotSize: 6,
  slotGap: 2,
  slotRadius: 1,
  slotBarMaxCapacity: 14,
  longBarWidth: 72,
  longBarHeight: 4,
  tabIndicatorWidth: 24,
  tabIndicatorHeight: 3,
  bannerBarWidth: 4,
} as const;

/** Icon sizes (spec 7). */
export const iconSize = { badge: 12, sportTag: 14, inline: 16, button: 20, header: 24, empty: 32 } as const;

// ---------------------------------------------------------------------------------------------------------------------
// Radius and elevation (spec 5)
// ---------------------------------------------------------------------------------------------------------------------

/** That's all of them. `full` is for avatars and status dots ONLY. List sections have no radius. */
export const radius = { sm: 4, md: 10, full: 9999 } as const;
/** Slot squares (1) and skeleton bars (2) are the only other values the spec names. */
export const radiusDetail = { slot: 1, skeleton: 2 } as const;

export const elevation = {
  /** Everything in the page: no shadow. */
  0: {},
  /** Sticky header after scroll: no shadow, a divider rule fades in instead. */
  1: {},
  /** Dialogs, sheets, toasts. */
  2: {
    shadowColor: color.shadow,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
} as const;

// ---------------------------------------------------------------------------------------------------------------------
// Motion (spec 9). Native driver only. Every animation has a reduced-motion alternative.
// ---------------------------------------------------------------------------------------------------------------------

export const motion = {
  duration: {
    pressIn: 80,
    pressOut: 120,
    listItem: 180,
    spotsChange: 200,
    joinMorph: 240,
    toastIn: 200,
    toastOut: 160,
    dialog: 200,
    headerRule: 120,
    liveDotLoop: 1600,
    skeletonLoop: 1000,
  },
  easing: {
    press: Easing.out(Easing.quad),
    standard: Easing.bezier(0.2, 0, 0, 1),
    out: Easing.out(Easing.cubic),
    in: Easing.in(Easing.cubic),
    inOut: Easing.inOut(Easing.ease),
    linear: Easing.linear,
  },
  /** Buttons only scale on press. */
  pressScale: 0.98,
  /** Tab icons scale on press. */
  tabPressScale: 0.92,
  liveDotMinOpacity: 0.35,
  skeletonMinOpacity: 0.55,
} as const;
