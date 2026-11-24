# Team creator license administration

- **Feature ID:** `team-creator-license-admin`
- **Status:** `verified`
- **Roadmap:** Stage C, official-team eligibility
- **Owners:** EKIPA administrators
- **Source:** Product specification, official-team eligibility and audited super-admin licenses

## Summary

Provide an authenticated API for authorized super administrators to grant, inspect, and revoke activity-scoped official-team creator licenses. Every grant and revocation records its actor, target, activity, expiry snapshot, reason, and timestamp. License operations do not alter player ranks.

## Actors

- Super administrator managing creator eligibility
- Verified player receiving a license
- EKIPA API and PostgreSQL database

## Source and current implementation

- `team_creator_licenses` exists in `services/api/src/main/resources/db/migration/V13__official_teams.sql`.
- Official-team creation checks for an unexpired license in `services/api/src/main/java/app/ekipa/api/team/OfficialTeamService.java`.
- No administrator role, license-management endpoint, revocation state, audit history, or management test exists yet.

## Requirements

### Functional requirements

1. Only a user assigned the `SUPER_ADMIN` database role may list, grant, or revoke creator licenses; authorization is checked against the database on every request.
2. A grant names an existing user and catalog activity, includes a required reason, and may have an optional future expiry.
3. Only one active license may exist per user/activity. An active grant cannot be duplicated; an expired or revoked license may be renewed.
4. Revocation is an explicit action and cannot erase the license or its audit history.
5. Grant and revoke events record the actor, target, activity, expiry snapshot, reason, and UTC timestamp.
6. Only a non-revoked, non-expired license grants eligibility; ranks remain independent and unchanged.
7. Admin role bootstrap is an operator-controlled database operation; this feature provides no API for self-promotion or role delegation.

### Non-functional requirements

1. Privacy: license data and audit events are administrator-only.
2. Security: unknown, unauthenticated, and non-super-admin requests cannot inspect or mutate license records.
3. Consistency: serialize grant/revoke decisions by target user and retain the unique user/activity constraint.
4. Localization: no mobile UI is in scope; API errors use the existing localized problem response conventions.
5. Observability: persist immutable grant/revoke events.

### Non-goals

- Creating or delegating administrator roles through the API
- Changing player rank or verification data
- Automatically granting licenses from rank or external provider data
- A web admin application

## Acceptance criteria

| ID | Scenario | Expected result | Evidence required |
|---|---|---|---|
| LCA-01 | A regular authenticated user calls an admin license endpoint | HTTP 403; no license or event changes | API integration test |
| LCA-02 | A super admin grants a license with a valid reason and optional expiry | License is persisted and a `GRANTED` event records the actor and request details | API integration test |
| LCA-03 | An active license is granted twice for the same user/activity | Second grant returns HTTP 409 without a second active license | API integration test |
| LCA-04 | A super admin revokes an active license | License remains auditable but is no longer eligible; a `REVOKED` event is recorded | API and team-eligibility integration tests |
| LCA-05 | A revoked or expired license is checked during team creation | License alone no longer qualifies the user | API integration test |
| LCA-06 | License administration runs against H2/PostgreSQL-mode test database | Migration and API tests pass; PostgreSQL concurrency remains a production gate | API verification |

## Architecture gate

- API contract impact: add authenticated `/v1/admin/team-creator-licenses` endpoints and schemas.
- Database/migration impact: add role assignment, license revocation/grant metadata, and append-only license event tables in a new Flyway migration.
- Transaction/invariant impact: lock target user before grant/revoke; preserve unique user/activity license identity and event snapshots.
- Mobile impact: none; admin web is not implemented.
- Privacy/security impact: database-backed `SUPER_ADMIN` role checks; no endpoint may grant or delegate this role.
- External dependencies and gates: initial super-admin assignment remains an operator-controlled secure database operation.
- ADR impact: none; remain within the accepted modular monolith.

## Contract notes

Use `POST` to grant and `POST /{id}/revoke` to revoke, avoiding request bodies on `DELETE`. List and mutation endpoints require bearer authentication and super-admin authorization.

## Verification

- `mvn -B -f services/api/pom.xml verify`
- Parse `packages/contracts/openapi.yaml` with an available YAML parser.
- `git diff --check`

## Risks and open decisions

- A production operator must securely bootstrap at least one super-admin role before the management API is usable; follow `docs/runbooks/super-admin-bootstrap.md`.
- PostgreSQL concurrency and deployment access controls require separate release verification.

## Implementation status

- Code: database-checked super-admin API, grant/regrant/revoke, and eligibility checks implemented.
- Tests: two focused H2 integration tests and full API verification pass; PostgreSQL concurrency remains a release gate.
- Contract: OpenAPI paths and schemas added and parsed.
- Migration: V17 applies in the H2 PostgreSQL-compatibility test database.
- Status document: updated; initial super-admin assignment remains an operator-controlled production gate.
