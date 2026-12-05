import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * Fails on user-facing text written directly in apps/mobile/src (and App.tsx) instead of
 * coming from @ekipa/i18n. See docs/runbooks/localization.md.
 *
 * Checked places:
 * - JSX text, and string literals placed directly in JSX ({"Hello"}, {ok ? "Yes" : "No"});
 * - string literals in the user-facing props below;
 * - string literals passed to message setters (setError, setNotice, ...) and Alert.alert/prompt.
 *
 * Text without any letter (numbers, punctuation, symbols such as "·", "—", "✓", "000000")
 * is not language-specific and is ignored.
 */

/** The only words allowed in source. Keep this list short; add a reason for each entry. */
export const ALLOWED_LITERALS: ReadonlyMap<string, string> = new Map([
  ["EKIPA", "Brand wordmark; it is the same in every language."],
]);

const USER_FACING_PROPS = new Set([
  "placeholder",
  "accessibilityLabel",
  "accessibilityHint",
  "title",
  "label",
  "message",
  "aria-label",
]);

/** Object properties that hold text a person reads: `{ label: "Save" }`, `{ accessibilityLabel: "Close" }`. */
const USER_FACING_PROPERTIES = new Set([
  "label",
  "title",
  "subtitle",
  "message",
  "placeholder",
  "helper",
  "hint",
  "body",
  "description",
  "accessibilityLabel",
  "accessibilityHint",
  "emptyTitle",
  "emptyBody",
]);

/** Toast and dialog helpers: `show("Saved")`, `toast.show(...)`, `showToast(...)`. */
const MESSAGE_CALLS = /^(show|showToast|toast\.show|notify)$/;

const MESSAGE_SETTER = /^set(Error|Notice|Success|Message|Status|Toast|[A-Z]\w*(Error|Notice|Message))$/;

export type Violation = { file: string; line: number; text: string };

function hasLetter(text: string): boolean {
  return /\p{L}/u.test(text);
}

/** String literals an expression can evaluate to, without looking inside calls or lookups. */
function literalTexts(node: ts.Expression): ts.Node[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node];
  if (ts.isTemplateExpression(node)) return [node.head, ...node.templateSpans.map((span) => span.literal)];
  if (ts.isParenthesizedExpression(node)) return literalTexts(node.expression);
  if (ts.isConditionalExpression(node)) return [...literalTexts(node.whenTrue), ...literalTexts(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const kind = node.operatorToken.kind;
    if (kind === ts.SyntaxKind.PlusToken) return [...literalTexts(node.left), ...literalTexts(node.right)];
    if (
      kind === ts.SyntaxKind.BarBarToken ||
      kind === ts.SyntaxKind.QuestionQuestionToken ||
      kind === ts.SyntaxKind.AmpersandAmpersandToken
    ) {
      return literalTexts(node.right);
    }
  }
  return [];
}

function textOf(node: ts.Node): string {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isJsxText(node)) return node.text;
  if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) return node.text;
  return "";
}

function calleeName(expression: ts.LeftHandSideExpression): string {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) {
    return `${calleeName(expression.expression)}.${expression.name.text}`;
  }
  return "";
}

/** Returns hard-coded user-facing strings in one TypeScript/TSX source text. */
export function findHardcodedStrings(source: string, file = "sample.tsx"): Violation[] {
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const violations: Violation[] = [];

  function report(node: ts.Node) {
    const text = textOf(node).replace(/\s+/g, " ").trim();
    if (!text || !hasLetter(text) || ALLOWED_LITERALS.has(text)) return;
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    violations.push({ file, line: line + 1, text });
  }

  function visit(node: ts.Node) {
    if (ts.isJsxText(node)) {
      report(node);
    } else if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) {
      literalTexts(node.expression).forEach(report);
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(sourceFile);
      if (USER_FACING_PROPS.has(name)) {
        if (ts.isStringLiteral(node.initializer)) report(node.initializer);
        else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
          literalTexts(node.initializer.expression).forEach(report);
        }
      }
    } else if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && USER_FACING_PROPERTIES.has(node.name.text)) {
      // Property values that are a single lower-case word are keys and token names ({ title: "title" }), not prose.
      literalTexts(node.initializer).forEach((literal) => {
        if (/\s|^[\p{Lu}]|[^\u0000-\u007f]/u.test(textOf(literal).trim())) report(literal);
      });
    } else if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression);
      const shortName = name.split(".").pop() ?? "";
      if (name === "Alert.alert" || name === "Alert.prompt" || MESSAGE_CALLS.test(name) || MESSAGE_SETTER.test(shortName)) {
        node.arguments.forEach((argument) => literalTexts(argument).forEach(report));
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" || entry.name === "__fixtures__" ? [] : sourceFiles(file);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

describe("hard-coded user-facing strings", () => {
  const mobileRoot = path.resolve(__dirname, "../../..");

  it("finds no hard-coded text in the phone app", () => {
    const files = [...sourceFiles(path.join(mobileRoot, "src")), path.join(mobileRoot, "App.tsx")];
    expect(files.length).toBeGreaterThan(10);
    const violations = files.flatMap((file) =>
      findHardcodedStrings(fs.readFileSync(file, "utf8"), path.relative(mobileRoot, file)),
    );
    expect(violations.map((item) => `${item.file}:${item.line} ${item.text}`)).toEqual([]);
  });

  it("reports each kind of violation (self-test)", () => {
    const sample = `
      import { Alert } from "react-native";
      export function Sample({ ok, setError }: { ok: boolean; setError: (v: string) => void }) {
        setError("Something went wrong");
        setProfileError(\`Could not load \${ok}\`);
        Alert.alert("Delete team?", "This cannot be undone");
        return (
          <View accessibilityLabel="Close dialog">
            <Text>Welcome back</Text>
            <Text>{"Sign in"}</Text>
            <Text>{ok ? "Saved" : copy.failed}</Text>
            <TextInput placeholder="Your email" />
            <Button title={"Continue"} label={ok && "Next step"} />
          </View>
        );
      }
    `;
    expect(findHardcodedStrings(sample).map((item) => item.text)).toEqual([
      "Something went wrong",
      "Could not load",
      "Delete team?",
      "This cannot be undone",
      "Close dialog",
      "Welcome back",
      "Sign in",
      "Saved",
      "Your email",
      "Continue",
      "Next step",
    ]);
  });

  it("catches text in object properties and toast calls (self-test)", () => {
    const sample = `
      const rows = [{ label: "Save changes", accessibilityLabel: "Close" }, { title: "title", label: "onBrand" }];
      toast.show("Saved");
      show("Could not save");
    `;
    expect(findHardcodedStrings(sample).map((item) => item.text)).toEqual(["Save changes", "Close", "Saved", "Could not save"]);
  });

  it("ignores translated text, symbols, numbers and the allow-list", () => {
    const sample = `
      export function Sample({ copy, name }: { copy: Record<string, string>; name: string }) {
        setError(copy.authError);
        setNotice("");
        const styles = { color: "#FFFFFF", fontWeight: "800" };
        return (
          <View accessibilityRole="button" testID="profile-card" style={{ position: "absolute" }}>
            <Text>EKIPA</Text>
            <Text>{copy.title} · @{name}</Text>
            <Text>{"\\n"}—✓</Text>
            <TextInput placeholder="000000" keyboardType="number-pad" />
            <Text>{copy.invite.replace("{name}", name)}</Text>
          </View>
        );
      }
    `;
    expect(findHardcodedStrings(sample)).toEqual([]);
  });

  it("keeps the allow-list short and explained", () => {
    expect(ALLOWED_LITERALS.size).toBeLessThanOrEqual(5);
    for (const [text, reason] of ALLOWED_LITERALS) {
      expect(text.trim()).toBe(text);
      expect(reason.length).toBeGreaterThan(10);
    }
  });
});
