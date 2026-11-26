# Super-admin creator-license console

- **Feature ID:** `admin-creator-license-console`
- **Status:** `implemented (first console slice)`
- **Roadmap:** Stage F, admin operations
- **Owners:** EKIPA super administrators
- **Source:** Product specification sections 02, 08, 16, 18, 19, and 21

## Summary

Create a Next.js web console for super administrators to sign in and manage audited, activity-scoped team creator licenses through the existing API. This is the first working admin surface, not the complete admin panel.

## Actors

- Authenticated `SUPER_ADMIN`
- Existing EKIPA API and its creator-license audit history
- Operator responsible for the initial super-admin bootstrap

## Source and current implementation

- The API exposes database-checked license list/grant/revoke/audit operations under `/v1/admin/team-creator-licenses`.
- `docs/runbooks/super-admin-bootstrap.md` defines the operator-only bootstrap path; the app must not create or delegate admin roles.
- The standalone `apps/admin` Next.js workspace implements this first console slice.

## Requirements

### Functional requirements

1. Provide localized sq/mk/en admin sign-in using the existing email/password API.
2. Keep opaque API access/refresh tokens in HttpOnly, SameSite cookies; never expose tokens to browser JavaScript or logs.
3. Use a same-origin server-side proxy for the existing API operations and rotate the session on 401 using the refresh endpoint.
4. List the latest creator-license records, grant or renew a license with a required reason and optional expiry, and revoke an active license with a required reason.
5. Show the persisted audit events for each license, including actor/target, activity, reason, expiry snapshot, and UTC timestamp.
6. Preserve backend `SUPER_ADMIN` authorization as the authority; present 403 clearly for accounts without the role.
7. Do not claim this is the complete admin panel. User moderation, reports, tournament approval, venue operations, analytics, and audited role management remain out of scope.

### Non-functional requirements

1. Privacy: do not store profile data or API tokens in local storage; do not log credentials, tokens, or license payloads.
2. Security: same-origin checks for browser mutations, HttpOnly/SameSite cookies, an API path/method allowlist, server-side role enforcement, and no role bootstrap endpoint.
3. Consistency: API database transactions and immutable license audit events remain authoritative.
4. Localization: user-facing sign-in, actions, state, and error copy in Albanian, Macedonian, and English.
5. Observability: surface API/network failures without success-shaped fallback data.

### Non-goals

- Initial or subsequent `SUPER_ADMIN` role assignment
- New API, data model, or permission policy
- Full operations dashboard, user sanctions, report appeals, tournament/venue management, or ranked adjustments
- Deployment, production secrets, or public account creation

## Acceptance criteria

| ID | Scenario | Expected result | Evidence required |
|---|---|---|---|
| AC-ALC-01 | User signs in | Existing API session is held only in HttpOnly cookies; browser UI receives no tokens | Route checks and app build |
| AC-ALC-02 | Regular user accesses license console | API 403 is shown; no data or mutation is allowed | Existing API authorization tests and UI handling |
| AC-ALC-03 | Super admin grants/renews or revokes license | Existing API validates action and persists its audit event | API integration tests and UI flow |
| AC-ALC-04 | Admin reviews a license's history | Existing audit events are displayed without mutation | API contract and UI flow |
| AC-ALC-05 | Browser mutation is cross-origin or route is unsupported | BFF rejects it before calling the API | Focused route tests |
| AC-ALC-06 | Admin workspace is built | Next.js production build and TypeScript check pass | CI-equivalent commands |

## Architecture gate

- API contract impact: no changes; consume existing license, event, login, refresh, and logout endpoints.
- Database/migration impact: none.
- Transaction/invariant impact: API remains authoritative for authorization, grant uniqueness, revocation, and immutable audit events.
- Mobile impact: none; create the standalone `apps/admin` Next.js workspace.
- Privacy/security impact: server-only token handling, strict cookie attributes, origin validation, explicit API allowlist, database-checked role on every call.
- External dependencies and gates: initial super-admin provisioning remains an approved operator database action. Production deployment must set `EKIPA_API_URL` and HTTPS.
- ADR impact: no change; retain the modular-monolith API.

## Verification

- `npm run typecheck`
- `npm run build --workspace @ekipa/admin`
- `npm run smoke-check --workspace @ekipa/admin` against a running production server
- `mvn -B -f services/api/pom.xml -Dtest=TeamCreatorLicenseAdminControllerTest test` (existing API implementation; not rerun in this shell because Maven is unavailable)
- Parse `packages/contracts/openapi.yaml` with an installed YAML parser.

## Risks and open decisions

- This narrow first console is not an administrator-wide management surface and must not be presented as one.
- An initial super-admin must already be securely provisioned using the documented runbook.
- Production HTTPS, secret management, CSP, security review, audit retention, and deployment configuration remain release gates.

## Implementation status

- Code: implemented for creator-license operations only
- Tests: workspace typecheck, production build, and route smoke checks pass; API test not rerun in this shell
- Contract: reuses existing paths and schemas
- Migration: none
- Status document: update only after app build and focused security checks
