# Team matches: QR check-in and PostgreSQL tests

## QR check-in secret

QR check-in tokens are HMAC-SHA256 signed, bound to one team match and one player, short-lived and single use.

- `APP_CHECKIN_TOKEN_SECRET`: the HMAC secret, at least 32 characters. Generate a random value per environment and keep it out of the repository.
  - When it is unset in the default (`prod`) profile, QR check-in answers HTTP 503 (`CHECK_IN_UNAVAILABLE`). Referee check-in still works.
  - When it is shorter than 32 characters, the server refuses to start.
  - Only the `dev` and `test` profiles set `app.check-in.allow-ephemeral-secret=true`. Without the variable, those profiles make a random secret at start-up, so tokens stop working after a restart.
- Changing the secret makes every token already issued invalid. Tokens live only minutes, so a rotation only affects check-ins that are in progress.

## Team-match timings (PROPOSED)

These can be changed in `services/api/src/main/resources/application.yml` under `app.team-match`:

- `check-in-opens-before: PT60M`: check-in opens 60 minutes before the match starts.
- `check-in-token-ttl: PT2M`: a QR token lives 2 minutes.
- `no-show-report-window: PT48H`: no-shows can be reported from the start until 48 hours after the end.

## Real PostgreSQL tests (Testcontainers)

The `*PostgresTest` classes in `services/api/src/test/java/app/ekipa/api/postgres` start `postgres:16` in Docker. They run every Flyway migration, the team-match flow, and the concurrency tests (parallel joins to a full match, parallel roster changes). `mvn verify` runs them, and so does `npm test`.

- When Docker is running, they run. The `npm test` summary then prints `PASSED   PostgreSQL tests: all N ran on real PostgreSQL (Docker)`.
- When Docker is not running, they are skipped, and the summary says `SKIPPED`. A skipped run does not prove anything about PostgreSQL.
- `EKIPA_REQUIRE_POSTGRES_TESTS=true` turns a missing Docker into a test failure. CI sets it.
