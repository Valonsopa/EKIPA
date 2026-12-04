import { brand, color, darkColor, neutral } from "../tokens";

/**
 * Recomputes every pair of docs/design/brand-and-ui.md section 2.7 from tokens.ts (WCAG 2.x relative
 * luminance) and fails below the spec's threshold: 4.5 for text, 3.0 for UI boundaries and graphics.
 */

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const match = /^#([0-9A-Fa-f]{6})$/.exec(hex);
  if (!match) throw new Error(`Not a 6-digit hex colour: ${hex}`);
  const n = parseInt(match[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const UI = 3.0;
const s = color.status;

/** [description, foreground, background, threshold] */
const PAIRS: ReadonlyArray<readonly [string, string, string, number]> = [
  ["text on bg", color.text, color.bg, TEXT],
  ["text on surface", color.text, color.surface, TEXT],
  ["text on sunken", color.text, color.sunken, TEXT],
  ["textSecondary on bg", color.textSecondary, color.bg, TEXT],
  ["textSecondary on surface", color.textSecondary, color.surface, TEXT],
  ["textSecondary on sunken", color.textSecondary, color.sunken, TEXT],
  ["textTertiary on bg", color.textTertiary, color.bg, TEXT],
  ["textTertiary on surface", color.textTertiary, color.surface, TEXT],
  ["textTertiary on sunken", color.textTertiary, color.sunken, TEXT],
  ["textDisabled on sunken", color.textDisabled, color.sunken, TEXT],
  ["onBrand on brand.500 (primary button)", color.onBrand, brand[500], TEXT],
  ["onBrand on brand.600 (pressed)", color.onBrand, brand[600], TEXT],
  ["textLink on surface", color.textLink, color.surface, TEXT],
  ["textLink on bg", color.textLink, color.bg, TEXT],
  ["textLink on brand.50 (pressed tertiary)", color.textLink, brand[50], TEXT],
  ["brand.800 on brand.100", brand[800], brand[100], TEXT],
  ["focus ring vs bg", color.focus, color.bg, UI],
  ["focus ring vs surface", color.focus, color.surface, UI],
  ["borderStrong vs surface", color.borderStrong, color.surface, UI],
  ["borderStrong vs bg", color.borderStrong, color.bg, UI],
  ["borderStrong vs sunken", color.borderStrong, color.sunken, UI],
  ["open fg on tint", s.open.fg, s.open.tint, TEXT],
  ["open fg on bg", s.open.fg, color.bg, TEXT],
  ["open dot on bg", s.open.dot, color.bg, UI],
  ["open dot on surface", s.open.dot, color.surface, UI],
  ["almostFull fg on tint", s.almostFull.fg, s.almostFull.tint, TEXT],
  ["almostFull fg on surface", s.almostFull.fg, color.surface, TEXT],
  ["almostFull dot on bg", s.almostFull.dot, color.bg, UI],
  ["almostFull dot on surface", s.almostFull.dot, color.surface, UI],
  ["full fg on tint", s.full.fg, s.full.tint, TEXT],
  ["full fg on surface", s.full.fg, color.surface, TEXT],
  ["white on live", s.live.on, s.live.fill, TEXT],
  ["white on confirmed", s.confirmed.on, s.confirmed.fill, TEXT],
  ["cancelled fg on tint", s.cancelled.fg, s.cancelled.tint, TEXT],
  ["error fg on tint", s.error.fg, s.error.tint, TEXT],
  ["error fg on surface", s.error.fg, color.surface, TEXT],
  ["error fg on bg", s.error.fg, color.bg, TEXT],
  ["white on destructive", s.error.on, s.error.fill, TEXT],
  ["white on destructive pressed", s.error.on, s.error.fillPressed, TEXT],
  ["warning fg on tint", s.warning.fg, s.warning.tint, TEXT],
  ["success fg on tint", s.success.fg, s.success.tint, TEXT],
  ["info fg on tint", s.info.fg, s.info.tint, TEXT],
  ["info fg on surface", s.info.fg, color.surface, TEXT],
  ["white on ink (toast, selected chip)", color.textInverse, color.text, TEXT],
  ["white on ink pressed (selected chip)", color.textInverse, color.inkPressed, TEXT],
  ["brand.500 action on ink toast", brand[500], color.text, TEXT],
  ["dark: text on bg", darkColor.text, darkColor.bg, TEXT],
  ["dark: text on surface", darkColor.text, darkColor.surface, TEXT],
  ["dark: textSecondary on surface", darkColor.textSecondary, darkColor.surface, TEXT],
  ["dark: textTertiary on surface", darkColor.textTertiary, darkColor.surface, TEXT],
  ["dark: borderStrong vs surface", darkColor.borderStrong, darkColor.surface, UI],
  ["dark: textLink on surface", darkColor.textLink, darkColor.surface, TEXT],
];

describe("token contrast (WCAG 2.x)", () => {
  it.each(PAIRS)("%s meets its threshold", (_name, fg, bg, threshold) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(threshold);
  });

  it("matches the spec's published ratios", () => {
    expect(contrastRatio(color.text, color.bg)).toBeCloseTo(16.46, 1);
    expect(contrastRatio(color.onBrand, brand[500])).toBeCloseTo(5.27, 1);
    expect(contrastRatio(color.borderStrong, color.sunken)).toBeCloseTo(3.28, 1);
  });

  it("forbids white text on orange (3.47:1)", () => {
    expect(contrastRatio(neutral[0], brand[500])).toBeLessThan(TEXT);
    expect(color.onBrand).not.toBe(neutral[0]);
  });

  it("keeps the divider decorative (never a control boundary)", () => {
    expect(contrastRatio(color.divider, color.surface)).toBeLessThan(UI);
  });
});
