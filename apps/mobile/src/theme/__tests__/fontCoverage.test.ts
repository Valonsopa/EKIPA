import fs from "node:fs";
import path from "node:path";
import { copy } from "@ekipa/i18n";
import { typeScale } from "../tokens";

/**
 * Glyph coverage of the bundled fonts (spec 3.1, 3.5). Every character that appears in sq, mk or en copy must
 * exist in each of the five bundled weights, otherwise Android and iOS silently fall back to a system font for
 * that letter (the "Ë looks different" bug). The TTFs are parsed directly (cmap formats 4 and 12).
 */

const FONT_FILES = [
  "fira-sans-extra-condensed/600SemiBold/FiraSansExtraCondensed_600SemiBold.ttf",
  "fira-sans-extra-condensed/700Bold/FiraSansExtraCondensed_700Bold.ttf",
  "ibm-plex-sans/400Regular/IBMPlexSans_400Regular.ttf",
  "ibm-plex-sans/500Medium/IBMPlexSans_500Medium.ttf",
  "ibm-plex-sans/600SemiBold/IBMPlexSans_600SemiBold.ttf",
];

function fontPath(relative: string): string {
  const packageJson = require.resolve(`@expo-google-fonts/${relative.split("/")[0]}/package.json`);
  return path.join(path.dirname(packageJson), relative.split("/").slice(1).join("/"));
}

/** The set of code points a TTF maps to a glyph. */
function codePointsOf(buffer: Buffer): Set<number> {
  const tableCount = buffer.readUInt16BE(4);
  let cmapOffset = -1;
  for (let i = 0; i < tableCount; i += 1) {
    const record = 12 + i * 16;
    if (buffer.toString("ascii", record, record + 4) === "cmap") cmapOffset = buffer.readUInt32BE(record + 8);
  }
  if (cmapOffset < 0) throw new Error("font has no cmap table");
  const subtableCount = buffer.readUInt16BE(cmapOffset + 2);
  const points = new Set<number>();
  for (let i = 0; i < subtableCount; i += 1) {
    const offset = cmapOffset + buffer.readUInt32BE(cmapOffset + 4 + i * 8 + 4);
    const format = buffer.readUInt16BE(offset);
    if (format === 4) {
      const segCount = buffer.readUInt16BE(offset + 6) / 2;
      const endCodes = offset + 14;
      const startCodes = endCodes + segCount * 2 + 2;
      for (let s = 0; s < segCount; s += 1) {
        const end = buffer.readUInt16BE(endCodes + s * 2);
        const start = buffer.readUInt16BE(startCodes + s * 2);
        for (let code = start; code <= end && code < 0xffff; code += 1) points.add(code);
      }
    } else if (format === 12) {
      const groups = buffer.readUInt32BE(offset + 12);
      for (let g = 0; g < groups; g += 1) {
        const start = buffer.readUInt32BE(offset + 16 + g * 12);
        const end = buffer.readUInt32BE(offset + 20 + g * 12);
        for (let code = start; code <= end; code += 1) points.add(code);
      }
    }
  }
  return points;
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "object" && value !== null) return Object.values(value).flatMap(strings);
  return [];
}

/** Letters that must render in the brand fonts: Albanian ë ç and the Macedonian-specific Cyrillic letters. */
const REQUIRED = "ëËçÇ" + "ѓЃќЌѕЅџЏљЉњЊјЈ" + "абвгдеж" + "–—…·€’„“«»";

describe("bundled font glyph coverage", () => {
  const fonts = FONT_FILES.map((file) => ({ file, points: codePointsOf(fs.readFileSync(fontPath(file))) }));

  it("parses every bundled font", () => {
    for (const font of fonts) {
      expect(font.points.size).toBeGreaterThan(300);
      expect(font.points.has(0x41)).toBe(true);
      // Sanity check that the parser does not just say yes: a CJK ideograph is not in these fonts.
      expect(font.points.has(0x4e2d)).toBe(false);
    }
  });

  it("covers the Albanian and Macedonian letters and the punctuation we print", () => {
    for (const font of fonts) {
      const missing = [...REQUIRED].filter((char) => !font.points.has(char.codePointAt(0) as number));
      expect([font.file, missing]).toEqual([font.file, []]);
    }
  });

  it("covers every character used in sq, mk and en copy (a gap would fall back to a system font)", () => {
    const used = new Set<string>();
    for (const locale of ["sq", "mk", "en"] as const) {
      for (const text of strings(copy[locale])) for (const char of text) used.add(char);
    }
    for (const font of fonts) {
      const missing = [...used].filter((char) => !/[\s\p{Cc}]/u.test(char) && !font.points.has(char.codePointAt(0) as number));
      expect([font.file, missing]).toEqual([font.file, []]);
    }
  });
});

describe("diacritic headroom (spec 3.5)", () => {
  /** Styles that only ever show digits: score, kit number, time. */
  const NUMBERS_ONLY = new Set(["score", "kitNumber", "time", "scoreCompact"]);

  it("gives every style that can contain letters a line-height of at least 1.15 x its size, so Ë Ç Ѓ Ќ are not clipped", () => {
    const tight = Object.entries(typeScale)
      .filter(([name, step]) => !NUMBERS_ONLY.has(name) && step.lineHeight / step.size < 1.15)
      .map(([name, step]) => `${name} ${step.size}/${step.lineHeight}`);
    expect(tight).toEqual([]);
  });

  it("gives number styles a line-height of at least 1.0 x size", () => {
    for (const name of NUMBERS_ONLY) {
      const step = typeScale[name as keyof typeof typeScale];
      expect(step.lineHeight / step.size).toBeGreaterThanOrEqual(1);
    }
  });

  it("bans italics everywhere (Macedonian italic Cyrillic uses different letter forms that React Native cannot select)", () => {
    const walk = (directory: string): string[] =>
      fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) return entry.name === "__tests__" ? [] : walk(file);
        return /\.tsx?$/.test(entry.name) ? [file] : [];
      });
    const offenders = walk(path.resolve(__dirname, "../.."))
      .filter((file) => /fontStyle:\s*["']italic["']/.test(fs.readFileSync(file, "utf8")))
      .map((file) => path.basename(file));
    expect(offenders).toEqual([]);
  });
});
