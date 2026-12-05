/**
 * EKIPA admin design tokens (docs/design/brand-and-ui.md section 11), the typed mirror of
 * src/app/tokens.css. Same brand colour, neutrals, status colours and fonts as the phone app; calmer, denser
 * sizes. Use the CSS custom properties (`var(--ek-...)`) in stylesheets and this object only where a value is
 * needed in TypeScript (inline styles, charts). src/lib/__tests__/design-tokens.test.ts keeps both in sync.
 */
export const adminTokens = {
  color: {
    canvas: "#FFFFFF",
    paper: "#F5F3EE",
    sunken: "#EBE8E1",
    divider: "#D6D1C6",
    border: "#857E72",
    text: "#17150F",
    textSecondary: "#4A463E",
    textTertiary: "#635E54",
    textInverse: "#FFFFFF",
    link: "#B23A0C",
    brand: "#F2541B",
    brandPressed: "#E04C16",
    brandSoft: "#FFF0E8",
    onBrand: "#17150F",
    focus: "#F2541B",
    openFg: "#1C6B34",
    openTint: "#E2F0E5",
    almostFullFg: "#7A4E00",
    almostFullTint: "#FBEFD0",
    fullFg: "#4A463E",
    fullTint: "#EBE8E1",
    live: "#C21F1A",
    confirmed: "#1C6B34",
    onStatus: "#FFFFFF",
    errorFg: "#B3261E",
    errorTint: "#FBE6E4",
    errorPressed: "#8F1E18",
    warningFg: "#7A4E00",
    warningTint: "#FBEFD0",
    successFg: "#1C6B34",
    successTint: "#E2F0E5",
    infoFg: "#1D5A9E",
    infoTint: "#E3ECF7",
    scrim: "rgba(23, 21, 15, 0.48)",
  },
  radius: { control: 4, dialog: 8, skeleton: 2 },
  size: {
    sidebar: 232,
    topbar: 56,
    contentPadding: 24,
    button: 36,
    tableRow: 40,
    tableRowCompact: 32,
    selectedBar: 2,
    navActiveBar: 3,
    badge: 22,
    badgeInset: 6,
    skeletonBar: 12,
  },
  type: {
    body: { size: 14, lineHeight: 20 },
    pageTitle: { size: 24, lineHeight: 28 },
    kpi: { size: 28, lineHeight: 32 },
    mono: { size: 13, lineHeight: 18 },
    badge: { size: 12, lineHeight: 16 },
  },
} as const;

export type AdminTokens = typeof adminTokens;

/** camelCase token name → CSS custom property name (`textSecondary` → `--ek-color-text-secondary`). */
export function cssVarName(group: "color" | "radius" | "size", name: string): string {
  return `--ek-${group}-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}
