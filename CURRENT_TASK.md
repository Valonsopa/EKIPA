tasks/T03.md
T03 — Team matches, check-in and real PostgreSQL tests
RECOMMENDED_AI: claude claude-opus-5-5, xhigh reasoning

# T03 - Team matches, check-in and real PostgreSQL tests

Status: Not started | Completion: 0% (0/4 gates)

Recommended AI: claude claude-opus-5-5, xhigh reasoning

- [ ] AUTO: Server integration tests cover team-vs-team matches (challenge, accept, roster lock), QR check-in with signed, expiring tokens, referee check-in, and no-show reports (AC-18); `npm test` passes
- [ ] AUTO: A Testcontainers PostgreSQL test suite runs all Flyway migrations on real PostgreSQL and includes concurrency tests (parallel joins to a full match, parallel roster changes) that prove no overbooking or double membership (AC-02, AC-07); `npm test` passes with Docker running
- [ ] AUTO: Mobile Jest tests cover the team match flow screens and the QR check-in screen (with the API mocked); `npm test` passes
- [ ] HUMAN: With the local stack running, create a team-vs-team match between two test teams, check players in by QR and by referee, report a no-show, and confirm that each step looks and behaves correctly

## Objective
Finish matches and teams. Two official teams can play each other. Players check in with a QR code or through a referee, and organisers can report no-shows (AC-18). The server is also proven on a real PostgreSQL database, including many people acting at the same time (AC-02, AC-07).

## Notes for the builder
- Add Testcontainers (`org.testcontainers:postgresql`, `junit-jupiter`) to `services/api/pom.xml`. Keep the existing H2 tests. Put the PostgreSQL tests in a group that `mvn verify` runs.
- Use row locks or conditional updates for capacity and roster limits. Do not rely on check-then-insert in Java.
- QR tokens: HMAC-signed, short expiry, single use, bound to match and user. The secret comes from an environment variable.
- Add a camera/QR scan dependency compatible with Expo SDK 58 (for example `expo-camera`).
- New migrations get the next numbers. Update `openapi.yaml` and i18n (sq, mk, en).
- Update AC-02, AC-07 and AC-18 in `docs/IMPLEMENTATION_STATUS.md`.
