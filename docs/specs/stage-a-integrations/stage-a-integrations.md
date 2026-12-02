# Stage A email, SMS, and localization

## Scope

- Email verification uses an adapter selected by `app.mail.provider`.
- SMS OTP challenges use a disabled-by-default adapter and hashed database state.
- The mobile app supports Albanian, Macedonian, and English with persistence.

## Architecture

- `MailSender`: `disabled`, `logging`, or `smtp`.
- `SmsSender`: `disabled` or `logging` in the current implementation.
- Phone challenge codes expire after ten minutes, allow five failed attempts, and require one minute between requests.
- Codes are stored only as SHA-256 hashes.
- Server error responses are RFC 9457 problem documents with a stable `code` (`EMAIL_NOT_CONFIGURED`, `SMS_NOT_CONFIGURED`, `SMS_RATE_LIMITED`, `PHONE_CODE_INVALID`). The server never sends translated text; the mobile app maps each code to a string in `@ekipa/i18n` (`apps/mobile/src/i18n/errorMessages.ts`).
- Phone verification counts an attempt with one atomic `UPDATE ... WHERE attempts < 5 AND expires_at > now` before comparing the code, so parallel guesses cannot exceed the limit. A correct code deletes the challenge, so it works once.
- The mobile language defaults to the device language when it is `sq`, `mk` or `en`, otherwise English, and the chosen language is saved with `expo-secure-store`.

## Acceptance gates

- AUTO: server tests prove mail adapter selection and SMS challenge expiry, attempt locking, and rate limiting
  (`MailAndSmsSenderSelectionTest`, `EmailVerificationThroughMailSenderTest`, `ProductionVerificationProfileTest`,
  `PhoneOtpControllerTest`, `PhoneOtpDisabledByDefaultTest`).
- AUTO: mobile tests prove i18n key parity (`theme/__tests__/localization.test.ts`) and that switching language changes
  the rendered app (`i18n/__tests__/languageSwitch.test.tsx`).
- AUTO: `i18n/__tests__/hardcodedStrings.test.ts` fails on hard-coded user-facing strings (see `docs/runbooks/localization.md`).
- HUMAN: a person verifies all screens and notification copy in all three languages.

## Production dependencies

- SMTP credentials and sender approval are external gates.
- SMS delivery credentials are an external gate; no provider is invoked in this implementation.
