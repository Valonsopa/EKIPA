/**
 * Files that still contain hex colour literals (for example #A78BFA in quotes) outside src/theme/tokens.ts.
 *
 * Rule (docs/design/brand-and-ui.md section 13): tokens.ts is the ONLY file with hex values. Screens use
 * tokens and the shared components from src/theme. Every screen is on the design system, so the list is empty. The test
 * src/theme/__tests__/noHexColours.test.ts fails if a listed file is already clean (so the list only shrinks)
 * and if any file NOT on the list contains a hex literal.
 *
 * Paths are relative to apps/mobile, with forward slashes.
 */
export const HEX_COLOUR_ALLOWLIST: readonly string[] = [];
