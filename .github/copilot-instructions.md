# EKIPA repository instructions

## Source of truth

- Read `docs/EKIPA_Specifikimi_i_Plote_i_Produktit_dhe_Implementimit.docx`, `docs/IMPLEMENTATION_STATUS.md`, `docs/adr/0001-modular-monolith.md`, `packages/contracts/openapi.yaml`, and `.github/workflows/ci.yml` before product or architecture changes.
- `docs/IMPLEMENTATION_STATUS.md` and `packages/contracts/openapi.yaml` are the evidence records for completed behavior. Never mark a feature implemented without corresponding code, tests, migration/contract changes, and CI evidence.
- Keep the accepted modular-monolith ADR in force unless a spec and architecture gate document a new decision.
- Preserve existing behavior and document external credentials, legal approvals, and provider dependencies as production gates, not as completed integrations.

## Repository map

- `services/api` is Java 21 / Spring Boot 3 / PostgreSQL / Flyway.
- `apps/mobile` is Expo React Native / React 19 / TypeScript.
- `packages/contracts/openapi.yaml` is the HTTP contract.
- `packages/i18n` contains shared localization.
- `infra/docker-compose.yml` provides local infrastructure.
- `docs/specs` contains feature specifications and their reusable templates.

## Change rules

- Prefer small changes aligned to an existing module, package, or screen.
- Use database constraints and transactions for invariants. Do not rely only on application validation.
- Keep API contracts, mobile types/calls, migrations, tests, implementation status, and localized copy consistent.
- Do not add generated, mock-only, or documentation-only behavior to status or acceptance criteria as if it were production complete.
- Do not claim concurrency, PostgreSQL, legal, deployment, or provider readiness unless evidence exists.
- Reuse existing auth, privacy, block, and rate-limit patterns instead of duplicating policy in controllers or screens.
- Add integration tests for API behavior and typechecks for mobile changes.

## Spec-driven workflow

1. Add or update a spec before implementation.
2. Record architecture decisions and dependencies in the spec.
3. Decompose work into independently verifiable backend, contract, mobile, test, security, and release tasks.
4. Implement only tasks backed by the spec and current status.
5. Verify with the smallest relevant CI-equivalent command.
6. Update `IMPLEMENTATION_STATUS.md` only after verification and leave acceptance criteria unchecked until their full behavior is proven.

## Validation

- API: `mvn -B -f services/api/pom.xml verify`
- Mobile: `npm run typecheck` and `npm run export:android --workspace @ekipa/mobile`
- OpenAPI: parse `packages/contracts/openapi.yaml` with an available YAML parser; do not install dependencies for validation.
- Markdown and YAML: verify relative links and paths, frontmatter, and repository conventions.
