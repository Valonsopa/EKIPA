import fs from "node:fs";
import path from "node:path";
import { HEX_COLOUR_ALLOWLIST } from "../hexColourAllowlist";

/**
 * Lint-like check (spec section 13): no hard-coded hex colours outside src/theme/tokens.ts. Screens that
 * predate the design system are listed in src/theme/hexColourAllowlist.ts until they are rebuilt.
 */

const APP_ROOT = path.resolve(__dirname, "../../..");
const HEX_LITERAL = /["'`]#(?:[0-9A-Fa-f]{3,4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})["'`]/;
const TOKENS_FILE = "src/theme/tokens.ts";

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function relative(file: string): string {
  return path.relative(APP_ROOT, file).split(path.sep).join("/");
}

const files = [...sourceFiles(path.join(APP_ROOT, "src")), path.join(APP_ROOT, "App.tsx")].map(relative);
const withHex = files.filter(
  (file) => file !== TOKENS_FILE && HEX_LITERAL.test(fs.readFileSync(path.join(APP_ROOT, file), "utf8")),
);

describe("hex colour literals", () => {
  it("appear only in tokens.ts and in the not-yet-rebuilt files on the allowlist", () => {
    const unexpected = withHex.filter((file) => !HEX_COLOUR_ALLOWLIST.includes(file));
    expect(unexpected).toEqual([]);
  });

  it("never appear in the design system itself (src/theme)", () => {
    expect(withHex.filter((file) => file.startsWith("src/theme/"))).toEqual([]);
  });

  it("has no stale allowlist entries (remove a file from the list once it is clean)", () => {
    const stale = HEX_COLOUR_ALLOWLIST.filter((file) => !withHex.includes(file));
    expect(stale).toEqual([]);
  });

  it("still finds hex values in tokens.ts (sanity check of the pattern)", () => {
    expect(HEX_LITERAL.test(fs.readFileSync(path.join(APP_ROOT, TOKENS_FILE), "utf8"))).toBe(true);
  });
});
