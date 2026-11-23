# Spec-driven development

EKIPA feature work follows a short lifecycle from intake to release. Specs are control documents, not evidence that code exists.

## Lifecycle

1. **Intake**
   - Record the roadmap stage or acceptance criterion.
   - Link the product specification, `docs/IMPLEMENTATION_STATUS.md`, relevant ADR, and OpenAPI contract.
   - Identify the actors, scope, non-goals, external dependencies, and production gates.

2. **Spec**
   - Use `docs/specs/templates/feature-spec-template.md`.
   - Place feature specs under `docs/specs/<feature-id>/`.
   - Separate requirements from current implementation. Name unknown decisions instead of filling them with assumptions.

3. **Architecture gate**
   - Confirm the accepted modular monolith remains appropriate.
   - Identify domain boundaries, transactions, database constraints, migrations, contract impact, privacy, and external dependencies.
   - Use `docs/specs/templates/architecture-gate-template.md` for material decisions or unresolved tradeoffs.

4. **Task decomposition**
   - Use `docs/specs/templates/task-breakdown-template.md`.
   - Split contract, migration, backend, mobile, test, security/privacy, and release work.
   - Define acceptance evidence for every task.

5. **Implementation**
   - Implement contract first, then backend/migration work, then mobile work if in scope.
   - Keep changes in existing modules and reuse auth, privacy, block, localization, and rate-limit patterns.
   - Add no runtime behavior outside the approved spec.

6. **Verification**
   - Run the smallest relevant test first, then CI-equivalent checks:
     - API: `mvn -B -f services/api/pom.xml verify`
     - Mobile: `npm run typecheck`
     - Android export: `npm run export:android --workspace @ekipa/mobile`
   - Parse OpenAPI YAML and inspect migrations/CI/configuration as applicable.
   - Record PostgreSQL-only, credential, or legal gates that H2, mocks, or local builds cannot prove.

7. **Review**
   - Review the implementation against the spec and acceptance criteria.
   - Check status, contract, migration, mobile types, localization, security/privacy, and CI.
   - Findings unsupported by code or tests must not become complete status.

8. **Release**
   - Verify environment requirements and external-provider gates.
   - Update `docs/IMPLEMENTATION_STATUS.md` only after evidence exists.
   - Keep store, deployment, credential, and legal approval items explicit until available.

## Status ownership

- Specs use statuses from `docs/specs/README.md`.
- `IMPLEMENTATION_STATUS.md` records repository behavior and production status; it is append/correct only, never reset.
- OpenAPI records the HTTP contract, not implementation status.
- A passed unit test, local mock, generated bundle, or documentation file is not enough for a checked acceptance criterion.
