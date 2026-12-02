failed reviews: 0

Round 1: tests green and committed with real progress, but no AUTO gate is fully evidenced yet.

1. Gate 1 (server tests) - add tests in services/api/src/test for what the gate names:
   a. Email verification goes through MailSender: a test where app.mail.provider=logging (or a mocked MailSender bean) proves register/resend calls sendVerificationCode with the code; with provider=disabled, prod profile returns 503 (extend ProductionVerificationProfileTest or similar). Also a test that SmtpMailSender is the bean when app.mail.provider=smtp (ApplicationContextRunner or @SpringBootTest with property) and DisabledMailSender is the default.
   b. SMS disabled-by-default: POST /v1/auth/phone/start with no app.sms.provider set returns 503 and writes no challenge row.
   c. SMS expiry: use a mutable/fixed Clock (test config) to prove a correct code is rejected after 10 minutes.
   d. SMS attempt limit: capture the real code (e.g. a test SmsSender bean or captured LoggingSmsSender call), send 5 wrong codes, then show the CORRECT code is still rejected. Today's test only sends wrong codes, so it cannot show lockout.
   e. SMS success path: correct code returns 200 {verified:true} and deletes the challenge (a second use fails).
   f. Rate limit: also show a new request is accepted after the 1-minute cooldown (advance the Clock) and resets attempts.
2. PhoneOtpService.verify does read-then-update without a transaction; make the attempt counter increment atomic (single UPDATE ... WHERE attempts < 5 and check the returned row count) so parallel guesses cannot exceed the limit. Add @Transactional.
3. Error codes: the task says server errors return stable error codes. The new endpoints throw ResponseStatusException with English text. Return a stable machine code (e.g. PHONE_CODE_INVALID, SMS_NOT_CONFIGURED, SMS_RATE_LIMITED) in the body, document it in openapi.yaml, and add matching i18n strings in sq, mk and en.
4. Gate 2: the test 'changes rendered copy when the language changes' only compares getCopy(...).navHome. Make it render something (react-test-renderer / @testing-library/react-native, adding the dev dependency if needed, or render the profile language picker) in sq, then switch to mk and en and assert the visible text changes. Keep the key-parity test (it is fine).
5. Gate 3: the scanner only matches literal text inside <Text>...</Text>. Extend it to user-facing attributes (placeholder, accessibilityLabel, title, label) and string literals passed to setError/Alert.alert, and add a self-test showing the scanner function fails on a sample violation. Move the scanner into its own test file, put the allow-list in one documented constant (and in docs/), and justify placeholder="000000" in AuthScreen.tsx or localize it.
6. Update AC-24 in docs/IMPLEMENTATION_STATUS.md only when gates 2 and 3 are green. Leave the HUMAN gate unticked.
7. Leave no uncommitted files: package-lock.json is modified and untracked by relay-commit; either include it deliberately (only if dependencies changed) or revert your change to it.
8. Report limits as PROPOSED in the final message (10-minute expiry, 5 attempts, 1-minute cooldown). Run npm test before finishing.
