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
- Server responses use stable HTTP statuses and do not localize text.

## Acceptance gates

- AUTO: server tests prove mail adapter selection and SMS challenge expiry, attempt locking, and rate limiting.
- AUTO: mobile tests prove i18n key parity, rendered copy changes, and no new unlocalized JSX text.
- HUMAN: a person verifies all screens and notification copy in all three languages.

## Production dependencies

- SMTP credentials and sender approval are external gates.
- SMS delivery credentials are an external gate; no provider is invoked in this implementation.
