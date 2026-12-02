import fs from "node:fs";
import path from "node:path";
import { copy, getCopy, type Locale } from "@ekipa/i18n";

function flattenKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("EKIPA localization", () => {
  it("has the same i18n keys in Albanian, Macedonian and English", () => {
    const locales: Locale[] = ["sq", "mk", "en"];
    const keySets = locales.map((locale) => new Set(flattenKeys(copy[locale])));
    const base = keySets[0];
    for (const keySet of keySets) {
      expect([...base].filter((key) => !keySet.has(key))).toEqual([]);
      expect([...keySet].filter((key) => !base.has(key))).toEqual([]);
    }
  });

  it("changes rendered copy when the language changes", () => {
    expect(getCopy("sq").navHome).not.toBe(getCopy("mk").navHome);
    expect(getCopy("mk").navHome).not.toBe(getCopy("en").navHome);
    expect(getCopy("en").navHome).toBe("Home");
  });

  it("does not introduce unlocalized JSX text", () => {
    const srcRoot = path.resolve(__dirname, "../../");
    const violations: string[] = [];
    // EKIPA/PILOT are brand/status labels; checkmarks are non-text status glyphs.
    const allowList = new Set(["EKIPA", "PILOT", "—", "✓"]);

    function scan(directory: string) {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) scan(file);
        if (!entry.isFile() || !/\.(ts|tsx)$/.test(entry.name)) continue;
        if (file.includes(`${path.sep}__tests__${path.sep}`)) continue;
        const source = fs.readFileSync(file, "utf8");
        const matches = source.match(/<Text[^>]*>\s*([^<>{}\n][^<>{}\n]*?)\s*<\/Text>/g) ?? [];
        for (const match of matches) {
          const text = match
            .replace(/^<Text[^>]*>\s*/, "")
            .replace(/\s*<\/Text>$/, "")
            .trim();
          if (text && !allowList.has(text) && !text.startsWith("{")) {
            violations.push(`${path.relative(srcRoot, file)}: ${text}`);
          }
        }
      }
    }

    scan(srcRoot);
    expect(violations).toEqual([]);
  });
});
