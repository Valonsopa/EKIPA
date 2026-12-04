import fs from "node:fs";
import path from "node:path";
import { adminTokens, cssVarName } from "../design-tokens";

const css = fs.readFileSync(path.join(__dirname, "../../app/tokens.css"), "utf8");
const globals = fs.readFileSync(path.join(__dirname, "../../app/globals.css"), "utf8");

function cssValue(name: string): string | undefined {
  const match = new RegExp(`${name}:\s*([^;]+);`).exec(css);
  return match?.[1].trim();
}

describe("admin design tokens", () => {
  it("declares every colour of the TypeScript mirror as a CSS custom property with the same value", () => {
    for (const [name, value] of Object.entries(adminTokens.color)) {
      expect([name, cssValue(cssVarName("color", name))?.toLowerCase().replace(/\s/g, "")]).toEqual([
        name,
        value.toLowerCase().replace(/\s/g, ""),
      ]);
    }
  });

  it("declares the radius and density values in px", () => {
    for (const group of ["radius", "size"] as const) {
      for (const [name, value] of Object.entries(adminTokens[group])) {
        expect([name, cssValue(cssVarName(group, name))]).toEqual([name, `${value}px`]);
      }
    }
  });

  it("uses the brand orange and no purple", () => {
    expect(adminTokens.color.brand).toBe("#F2541B");
    expect(css.toLowerCase()).not.toContain("a78bfa");
  });

  it("is imported first by globals.css", () => {
    expect(globals.trimStart().startsWith('@import "./tokens.css";')).toBe(true);
  });
});
