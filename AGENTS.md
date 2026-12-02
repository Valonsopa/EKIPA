# AGENTS.md — rules for coding agents on EKIPA

Read `PLAN.md` first, then the task file you were given in `tasks/`. The product specification is tracked in `docs/IMPLEMENTATION_STATUS.md`. Role descriptions in `.github/agents/` (backend, contract, mobile, test, security/privacy, reviewer, release) are guidance only. Where they differ from this file, this file wins.

## Stack

- Server: Java 21, Spring Boot 3, PostgreSQL, Flyway, Maven (`services/api/pom.xml`).
- Phone app: Expo / React Native, React 19, TypeScript (`apps/mobile`).
- Admin site: Next.js, TypeScript (`apps/admin`).
- Shared: `packages/contracts/openapi.yaml`, `packages/i18n`. Node.js 24 with npm workspaces.
- Tests: JUnit and Spring Boot tests (H2 today; Testcontainers PostgreSQL from T03), Jest for mobile and admin.
- Local infrastructure: `infra/docker-compose.yml`.

## Folder layout

```
services/api/                 Spring Boot server
  src/main/java/...           code, grouped by feature package
  src/main/resources/db/migration/V<n>__<name>.sql   Flyway migrations (next number after the highest; never edit an existing one)
  src/test/java/...           server tests
apps/mobile/                  Expo app
  src/<feature>/              screens and logic per feature (auth, explore, matches, teams, ...)
  src/theme/                  sport themes and shared components
  src/**/__tests__/*.test.ts(x)   Jest tests
apps/admin/                   Next.js admin
  src/app/                    pages and route handlers
  src/lib/                    API helpers
  src/**/__tests__/*.test.ts(x)   Jest tests
packages/contracts/openapi.yaml   update it for every new or changed endpoint
packages/i18n/                sq (Albanian), mk (Macedonian) and en strings; add every new user-facing string in all three
scripts/                      cross-platform Node helper scripts (for example test-all.mjs)
docs/                         specification, ADRs, runbooks, IMPLEMENTATION_STATUS.md
infra/                        docker-compose and deployment files
```

## The command that runs ALL automatic tests

```
npm test
```

Run it from the project root. It installs packages, type-checks mobile and admin, runs the Jest tests for mobile and admin, then runs `mvn -B -f services/api/pom.xml verify`. Its exit code is 0 only if every step passed. Java 21 and Maven must be on PATH. From T03 on, Docker must be running for the PostgreSQL tests.

## Code style

- Java: constructor injection, one feature per package, validate at the controller boundary, put business rules in services, and use explicit transactions for anything that changes rankings, rosters or brackets.
- TypeScript: `strict` mode, no `any`, function components with hooks, and every user-facing string from `@ekipa/i18n`.
- Every endpoint change updates `openapi.yaml`. Every schema change is a new Flyway migration.
- Outside services (email, SMS, Steam, FACEIT, push, storage) go behind an interface with a "disabled/unavailable" implementation selected by configuration. Never commit secrets. Use environment variables, and document each one in `docs/`.
- Keep changes small and focused on the task. Update `docs/IMPLEMENTATION_STATUS.md` when you finish an acceptance criterion.

## Agent Relay rules

- Never push, merge or delete branches. Work only on the current branch (`agent-run`).
- Never mark a task finished, and never tick an AUTO gate, unless its test command passed in that same run. Always run `npm test` before you finish.
- Never tick a gate that needs the person's judgement (any gate whose text says HUMAN).
- Commit only files you changed on purpose. Do not commit generated output, `node_modules`, `target/`, `.env` files or unrelated edits.
- Update the task file's `Status:` and `Completion:` line to match the gates you actually ticked.
