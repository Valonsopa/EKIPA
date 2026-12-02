tasks/T01.md
T01 — Finish Stage A: email, phone codes and three languages
RECOMMENDED_AI: claude claude-opus-5-5, high reasoning

# T01 - Finish Stage A: email, phone codes and three languages

Status: In progress | Completion: 0% (0/4 gates)

Recommended AI: claude claude-opus-5-5, high reasoning

- [ ] AUTO: Server tests cover email verification through a mail-sender interface (disabled, logging and SMTP implementations chosen by config) and SMS one-time codes behind a disabled-by-default switch (expiry, attempt limit, rate limit); `npm test` passes
- [ ] AUTO: A Jest test in `packages/i18n` (or `apps/mobile`) fails if any key is missing from `sq`, `mk` or `en`, and a mobile test checks that changing the language changes the rendered text; `npm test` passes
- [ ] AUTO: A mobile test scans `apps/mobile/src` and fails on hard-coded user-facing strings outside `@ekipa/i18n` (with a short, documented allow-list); `npm test` passes
- [ ] HUMAN: In the phone app, switch the language between Albanian, Macedonian and English and check that every screen, error message and notification changes language and reads correctly

## Objective
Finish Stage A of the specification. Email verification sends real email when a mail provider is configured, and is clearly switched off when it is not. Phone sign-in by one-time SMS code is built behind a switch, ready for an SMS provider. Every screen, error and notification is fully translated (AC-24).

## Notes for the builder
- Server: add a `MailSender` interface with `DisabledMailSender`, `LoggingMailSender` (dev) and `SmtpMailSender` (Spring Mail, settings from environment variables). Do the same for an `SmsSender`. Keep the existing fake test code working in the test profile only.
- Add a Flyway migration (next number after V18) for phone OTP challenges if you need one. Store only hashed codes.
- Server error responses return stable error codes. The app maps them to translated messages. Do not send translated text from the server.
- Add the endpoints to `packages/contracts/openapi.yaml`.
- Mobile: add a language picker (on the profile screen) and persist the choice with `expo-secure-store` or async storage. Default to the device language when it is sq, mk or en, otherwise en.
- Document the new environment variables in `docs/` (a runbook section for email and SMS).
- Update AC-24 in `docs/IMPLEMENTATION_STATUS.md` when it is done.

## Review log
Relay review 2026-12-02 — commit a45aa11 — tests PASS — gates 0/4 — Built by copilot (chosen automatically). Mail/SMS adapters, V20 OTP migration, persisted language and a key-parity test landed, but the server tests lack OTP expiry/success/lockout and mail-flow coverage, the 'rendered text' test only compares two copy strings, and the hard-coded-string scanner only checks literal <Text> children.
