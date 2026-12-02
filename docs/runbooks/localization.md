# Localization (sq, mk, en)

Every user-facing string in the phone app comes from `@ekipa/i18n` (`packages/i18n/src/index.ts`), with the same keys in Albanian (`sq`), Macedonian (`mk`) and English (`en`).

## Automatic checks (run by `npm test`)

- `apps/mobile/src/theme/__tests__/localization.test.ts`: every key exists in all three languages, no text is empty, and `{placeholders}` match.
- `apps/mobile/src/i18n/__tests__/languageSwitch.test.tsx`: renders the app, switches sq → mk → en → sq and checks the visible text and the saved choice.
- `apps/mobile/src/i18n/__tests__/errorMessages.test.ts`: every server error `code` maps to translated text.
- `apps/mobile/src/i18n/__tests__/hardcodedStrings.test.ts`: scans `apps/mobile/src` and `App.tsx` with the TypeScript parser and fails on hard-coded text.

## What the hard-coded string scanner checks

- JSX text and string literals placed directly in JSX, including both sides of `cond ? "a" : "b"`.
- String literals in the props `placeholder`, `accessibilityLabel`, `accessibilityHint`, `title`, `label`, `message` and `aria-label`.
- String literals passed to message setters (`setError`, `setNotice`, `setSuccess`, `set…Error`, …) and to `Alert.alert` / `Alert.prompt`.

Text with no letters (numbers, punctuation and symbols such as `000000`, `·`, `—`, `✓`) is not language-specific and is ignored.

## Allow-list

The allow-list is the `ALLOWED_LITERALS` constant in `hardcodedStrings.test.ts`. Keep it short and give a reason for each entry:

| Text | Reason |
| --- | --- |
| `EKIPA` | Brand wordmark; it is the same in every language. |

To fix a failure, add a key to all three languages in `@ekipa/i18n` and use it. Do not widen the allow-list for normal text.
