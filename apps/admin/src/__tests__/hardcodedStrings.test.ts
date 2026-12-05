import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * Fails on user-facing text written directly in the admin pages and components instead of coming from
 * @ekipa/i18n (same rule as the phone app's test, adapted to DOM props). Server route handlers under
 * src/app/api are not checked: their English problem details are never shown, the pages translate by status.
 *
 * Checked: JSX text, string literals placed directly in JSX, and string literals in the user-facing props below.
 * Text without a letter (numbers, "·", "—", "@") is language-neutral and ignored.
 */

const ALLOWED_LITERALS: ReadonlyMap<string, string> = new Map([["EKIPA", "Brand wordmark; the same in every language."]]);

const USER_FACING_PROPS = new Set(["placeholder", "aria-label", "title", "alt", "label", "aria-description", "aria-placeholder"]);

type Violation = { file: string; line: number; text: string };

function literalTexts(node: ts.Expression): ts.Node[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node];
  if (ts.isTemplateExpression(node)) return [node.head, ...node.templateSpans.map((span) => span.literal)];
  if (ts.isParenthesizedExpression(node)) return literalTexts(node.expression);
  if (ts.isConditionalExpression(node)) return [...literalTexts(node.whenTrue), ...literalTexts(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const kind = node.operatorToken.kind;
    if (kind === ts.SyntaxKind.PlusToken) return [...literalTexts(node.left), ...literalTexts(node.right)];
    if (kind === ts.SyntaxKind.BarBarToken || kind === ts.SyntaxKind.QuestionQuestionToken || kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      return literalTexts(node.right);
    }
  }
  return [];
}

function textOf(node: ts.Node): string {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isJsxText(node)) return node.text;
  if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) return node.text;
  return "";
}

export function findHardcodedStrings(source: string, file = "sample.tsx"): Violation[] {
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const violations: Violation[] = [];
  function report(node: ts.Node) {
    const text = textOf(node).replace(/\s+/g, " ").trim();
    if (!text || !/\p{L}/u.test(text) || ALLOWED_LITERALS.has(text)) return;
    violations.push({ file, line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1, text });
  }
  function visit(node: ts.Node) {
    if (ts.isJsxText(node)) {
      report(node);
    } else if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) {
      literalTexts(node.expression).forEach(report);
    } else if (ts.isJsxAttribute(node) && node.initializer && USER_FACING_PROPS.has(node.name.getText(sourceFile))) {
      if (ts.isStringLiteral(node.initializer)) report(node.initializer);
      else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) literalTexts(node.initializer.expression).forEach(report);
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return violations;
}

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return ["__tests__", "api", "test-support"].includes(entry.name) ? [] : sourceFiles(file);
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [file] : [];
  });
}

describe("hard-coded user-facing strings in the admin site", () => {
  const root = path.resolve(__dirname, "../..");

  it("finds no hard-coded text in the pages and components", () => {
    const files = sourceFiles(path.join(root, "src"));
    expect(files.length).toBeGreaterThan(8);
    const violations = files.flatMap((file) => findHardcodedStrings(fs.readFileSync(file, "utf8"), path.relative(root, file)));
    expect(violations.map((item) => `${item.file}:${item.line} ${item.text}`)).toEqual([]);
  });

  it("reports each kind of violation (self-test)", () => {
    const sample = `
      export function Sample({ ok, text }: { ok: boolean; text: Record<string, string> }) {
        return (
          <div aria-label="Close dialog" title={"Hint"}>
            <p>Welcome back</p>
            <span>{ok ? "Saved" : text.failed}</span>
            <input placeholder="Your email" />
          </div>
        );
      }
    `;
    expect(findHardcodedStrings(sample).map((item) => item.text)).toEqual(["Close dialog", "Hint", "Welcome back", "Saved", "Your email"]);
  });

  it("ignores translated text, symbols and the brand name", () => {
    const sample = `
      export function Sample({ text, name }: { text: Record<string, string>; name: string }) {
        return (<div className="ek-panel" role="status"><strong>EKIPA</strong><p>{text.title} · @{name}</p><span>—</span></div>);
      }
    `;
    expect(findHardcodedStrings(sample)).toEqual([]);
  });

  it("sets the document language from the chosen language", () => {
    const layout = fs.readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
    expect(layout).toMatch(/<html lang="sq"/);
    const shell = fs.readFileSync(path.join(root, "src/components/admin-shell.tsx"), "utf8");
    expect(shell).toContain("document.documentElement.lang = locale");
  });
});
