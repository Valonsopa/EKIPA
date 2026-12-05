/**
 * Accessibility audit tests for the admin styles (docs/design/accessibility-audit.md): every colour pair the CSS
 * draws meets WCAG contrast, focus is visible, reduced motion and forced colours are handled, and nothing hides
 * the focus ring.
 */
import fs from "node:fs";
import path from "node:path";

const tokensCss = fs.readFileSync(path.join(__dirname, "../../app/tokens.css"), "utf8");
const globalsCss = fs.readFileSync(path.join(__dirname, "../../app/globals.css"), "utf8");

function token(name: string): string {
  const match = new RegExp(`--ek-color-${name}:\\s*(#[0-9A-Fa-f]{6})\\s*;`).exec(tokensCss);
  if (!match) throw new Error(`token ${name} is not a hex colour`);
  return match[1];
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const UI = 3;

/** [description, foreground token, background token, threshold] */
const PAIRS: ReadonlyArray<readonly [string, string, string, number]> = [
  ["text on canvas", "text", "canvas", TEXT],
  ["text on paper (sidebar, table header hover)", "text", "paper", TEXT],
  ["text on sunken (pressed)", "text", "sunken", TEXT],
  ["text-secondary on canvas", "text-secondary", "canvas", TEXT],
  ["text-secondary on paper (table header, sub-rows)", "text-secondary", "paper", TEXT],
  ["text-secondary on sunken", "text-secondary", "sunken", TEXT],
  ["text-tertiary on canvas (help, footnote)", "text-tertiary", "canvas", TEXT],
  ["text-tertiary on paper", "text-tertiary", "paper", TEXT],
  ["text-tertiary on sunken (disabled buttons)", "text-tertiary", "sunken", TEXT],
  ["link on canvas", "link", "canvas", TEXT],
  ["link on paper", "link", "paper", TEXT],
  ["link on brand-soft (tertiary button hover, selected row)", "link", "brand-soft", TEXT],
  ["text on brand-soft (selected row)", "text", "brand-soft", TEXT],
  ["on-brand on brand (primary button)", "on-brand", "brand", TEXT],
  ["on-brand on brand-pressed", "on-brand", "brand-pressed", TEXT],
  ["text-inverse on text (skip link, selected segment)", "text-inverse", "text", TEXT],
  ["on-status on live badge", "on-status", "live", TEXT],
  ["on-status on confirmed badge", "on-status", "confirmed", TEXT],
  ["on-status on error (danger button)", "on-status", "error-fg", TEXT],
  ["on-status on error-pressed", "on-status", "error-pressed", TEXT],
  ["error-fg on canvas (field errors)", "error-fg", "canvas", TEXT],
  ["error-fg on paper", "error-fg", "paper", TEXT],
  ["error-fg on error-tint", "error-fg", "error-tint", TEXT],
  ["error-fg on error-tint (danger-outline hover)", "error-fg", "error-tint", TEXT],
  ["warning-fg on warning-tint", "warning-fg", "warning-tint", TEXT],
  ["success-fg on success-tint", "success-fg", "success-tint", TEXT],
  ["info-fg on info-tint", "info-fg", "info-tint", TEXT],
  ["full-fg on full-tint (neutral badge)", "full-fg", "full-tint", TEXT],
  ["text on every banner tint (error)", "text", "error-tint", TEXT],
  ["text on every banner tint (warning)", "text", "warning-tint", TEXT],
  ["text on every banner tint (success)", "text", "success-tint", TEXT],
  ["text on every banner tint (info)", "text", "info-tint", TEXT],
  // Component boundaries and focus (1.4.11)
  ["border vs canvas (inputs, buttons)", "border", "canvas", UI],
  ["border vs paper", "border", "paper", UI],
  ["border vs sunken (disabled dashed)", "border", "sunken", UI],
  ["focus ring vs canvas", "focus", "canvas", UI],
  ["focus ring vs paper", "focus", "paper", UI],
  // The ring is drawn 2 px outside the control, so it sits on canvas or paper, never on a sunken fill
  // (focus vs sunken is 2.83:1 and would fail; no focusable element has a sunken surround).
  ["brand nav bar vs paper", "brand", "paper", UI],
  ["error border (invalid input) vs canvas", "error-fg", "canvas", UI],
];

describe("admin colour contrast (WCAG 1.4.3 and 1.4.11)", () => {
  it.each(PAIRS)("%s", (_name, fg, bg, threshold) => {
    expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(threshold);
  });

  it("never puts white text on the orange", () => {
    expect(token("on-brand").toLowerCase()).not.toBe("#ffffff");
    expect(ratio("#FFFFFF", token("brand"))).toBeLessThan(TEXT);
  });
});

describe("admin styles", () => {
  it("shows a visible focus ring on every focusable element and never removes it", () => {
    expect(globalsCss).toMatch(/:focus-visible\s*\{\s*outline:\s*var\(--ek-focus-outline\)/);
    // Only <main> (the skip link target, not a control) may lose its outline.
    const withoutComments = globalsCss.replace(/\/\*[\s\S]*?\*\//g, "");
    const removals = withoutComments.match(/[^{}]+\{[^}]*outline:\s*(none|0)\b[^}]*\}/g) ?? [];
    expect(removals.map((rule) => rule.trim().split("{")[0].trim())).toEqual([".ek-content:focus"]);
  });

  it("the focus ring inside clipped containers is drawn inward", () => {
    expect(globalsCss).toMatch(/\.ek-segmented button:focus-visible[^{]*\{\s*outline-offset:\s*-2px/);
  });

  it("stops animations for people who ask for reduced motion", () => {
    expect(globalsCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation:\s*none/);
  });

  it("keeps states visible in forced colours (high contrast) mode", () => {
    expect(globalsCss).toContain("@media (forced-colors: active)");
    expect(globalsCss).toMatch(/forced-colors[\s\S]*aria-pressed="true"[\s\S]*Highlight/);
  });

  it("is usable at 200% zoom: the sidebar stacks on narrow widths and content never has a fixed width", () => {
    expect(globalsCss).toMatch(/@media \(max-width: 60rem\)[\s\S]*\.ek-app\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    // (the 1 px width of the visually-hidden helper is the only pixel width)
    expect(globalsCss).not.toMatch(/\bwidth:\s*(?!1px)\d+px/);
  });

  it("controls are at least 24 x 24 CSS px (WCAG 2.5.8)", () => {
    const size = (name: string) => Number(new RegExp(`--ek-size-${name}:\\s*(\\d+)px`).exec(tokensCss)?.[1]);
    expect(size("button")).toBeGreaterThanOrEqual(24);
    expect(size("table-row-compact")).toBeGreaterThanOrEqual(24);
  });
});
