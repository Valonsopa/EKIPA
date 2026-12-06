# Test baseline (T09)

- **Run date:** 2026-12-06, started 12:04 local, 6 min 15 s
- **Commit:** `41de55d` on `launch-polish`. It is `459f247` (the commit on `main` that the plan describes) plus 14 relay commits that only add `tasks/T09.md` to `tasks/T22.md` and relay loop state (229 inserted lines, no application code).
- **Working tree:** clean at the start of the run. No application file was changed by T09.
- **Command:** `npm test` from the repository root (it installs packages, then runs the five steps below and stops at the first failure).
- **Result: exit code 0. Every step passed. No failure was hidden or retried.**

| Step | Result | Counts |
|---|---|---|
| Type check (mobile and admin) | PASSED | `tsc --noEmit`, no errors |
| Phone app tests (Jest) | PASSED | 35 suites, 533 tests (36 suites, 556 tests after T09 added its 23-test spec check) |
| Admin site tests (Jest) | PASSED | 19 suites, 138 tests |
| Phone app Android export (Expo) | PASSED | `Exported: dist` |
| Server tests (Maven `verify`) | PASSED | 382 tests, 0 failures, 0 errors, **44 skipped** |

## What the baseline does not prove

**All 44 skipped server tests are the PostgreSQL / Testcontainers tests.** Docker is not running on this machine, so the project's own test runner printed "PostgreSQL tests: 44 of 44 skipped because Docker is not running". They sit in these 12 classes (`app.ekipa.api.postgres`):

`AccountDeletionPostgresTest` (2), `AdminPostgresTest` (6), `ApiDockerImagePostgresTest` (2), `CompetitionPostgresTest` (7), `ConcurrencyPostgresTest` (5), `DevSeedPostgresTest` (3), `FlywayMigrationsPostgresTest` (2), `ModerationPostgresTest` (4), `OfficialTeamInvitationPostgresTest` (1), `PilotAcceptancePostgresTest` (1), `RatingConcurrencyPostgresTest` (3), `TeamMatchPostgresTest` (8).

Consequences for T10 to T22:

- Migrations V1 to V30 were last proven on PostgreSQL in an earlier session (see `docs/IMPLEMENTATION_STATUS.md`), **not in this run**. H2 passed.
- Every new constraint or race rule (XP uniqueness, availability sessions, conversation provisioning, membership) can be tested on H2 only until Docker is available. A task that depends on one must say "PostgreSQL proof pending" and may not tick that part of its gate.
- To close this: start Docker Desktop (or run CI) and re-run `npm test`; the same 44 tests then run. The result belongs in this file as a dated addition.

Also not covered by this baseline: the app was not run on a device or emulator in this run (the emulator was unavailable); all human gates in `tasks/` stay open; nothing was tested against real email, SMS, Steam, FACEIT, push or storage providers.

## Known issue found while auditing (not a test failure)

Bio length is 500 on the phone and 280 on the server (audit conflict C1). No existing test covers it, which is why the suite is green. T12 must add one.

## Run history, nothing hidden

1. **Baseline run** (before any T09 change other than documents): exit 0, as in the table above.
2. **Second run, after adding `apps/mobile/src/__tests__/socialUpgradeSpec.test.ts`: FAILED.** 6 tests in `src/search/__tests__/SearchScreen.test.tsx` failed. The first one hit Jest's 5 s timeout while the full suite loaded the machine, and the other five were knock-on failures (overlapping `act()` calls). The same file passed 3 of 3 times when run alone (8 tests, about 10 s each time) and in the baseline run. Cause: each test waits out several 350 ms search debounces, which leaves too little margin under load. Not a product fault. Fix: `jest.setTimeout(20000)` in that test file (a test-only change).
3. **Third run, with the fix: exit 0.** Type check, mobile 36 suites / 556 tests, admin 19 suites / 138 tests, Android export, API 382 tests (0 failures, 44 skipped). 6 min 26 s.

The AUTO gate of T09 is ticked on the strength of run 3 only.
