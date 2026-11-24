# Official teams

- **Feature ID:** `official-teams`
- **Status:** `implementing`
- **Roadmap:** Stage C
- **Acceptance criteria:** AC-02, AC-03, AC-04, AC-05
- **Implementation:** Partial; acceptance criteria remain unchecked until their full evidence gates are met.

## Summary

This slice defines official-team creation, membership, invitations, and roster roles. It is distinct from casual squads, casual matches, team availability, and tournament organizations.

Official-team runtime, mobile, contract, and H2 test coverage now exists. Casual squads remain separate and do not confer official-team membership or exclusivity. AC-02 through AC-05 remain open until all acceptance evidence, including PostgreSQL verification, is complete.

## Actors

- Authenticated eligible user acting as team owner or captain
- Authenticated player joining, inviting, or viewing a team
- EKIPA API
- Optional licensed-rank authority or review process; no integration exists yet

## Requirements

### AC-02: One active official team per activity

A user must not hold active membership in a second official team for the same activity. AC-02 defines active official-team membership, while the status model must distinguish pending/draft team creation and later activation. A conflicting create or join operation must return HTTP `409`.

The product specification allows a user to belong to no more than one active official team per activity. The current schema has `PENDING`, `ACTIVE`, and `ARCHIVED` statuses and a unique user/activity membership constraint; pending membership currently reserves that slot. Whether that reservation should begin only on activation remains an open product decision.

### AC-03: Official team membership across activities

The same user may join official teams for different activities. The invariant is per activity, not global.

### AC-04: Rank eligibility and licenses

Official-team creation requires the captain to have Gold I or higher rank in the activity, or an active admin-granted team-creator license. The captain must also be verified, eligible, and not suspended. A below-Gold-I captain without a license must be rejected with an eligibility reason.

The license schema, expiry, revocation, and audit behavior are specified in `docs/specs/team-creator-license-admin/team-creator-license-admin.md`. Initial super-admin bootstrap is an operator-controlled production gate. No external rank or license integration is implemented.

The spec must not assume that a profile rank, a mock rank, or a licensed flag is production evidence.

### AC-05: Atomic captain team creation

Creating an eligible Gold I and verified captain's pending team and that captain's membership must complete atomically. An eligible captain covered by an approved license is a separate, explicitly licensed path. A failure in one operation must roll back both, and the team must not exist without its captain membership.

The membership and team creation states are enforced under transactions and database constraints. A pending team is not yet an active team for AC-02 unless the approved lifecycle says otherwise.

### Cross-cutting requirements

- Authentication and object-level authorization are required.
- Reciprocal block behavior is enforced for invitations and discovery.
- Activity and format data comes from the existing localized catalog.
- Privacy and rank/verification fields remain protected under the existing profile rules.
- Mobile team flows and shared localized copy are implemented.

## Non-goals

- Team versus team match rules
- Tournament invitations
- Tournament fixtures or rankings
- External rank verification
- Replacing casual squads or casual matches

## Architecture gate

- **Repository decision:** remain in the Spring Boot modular monolith under an independent team domain module.
- **Consistency:** team membership uniqueness and captain membership must be transactionally and database-enforced.
- **Contract:** Team paths/schemas and status codes are present in `packages/contracts/openapi.yaml`.
- **Database:** Flyway migration and constraints are required; migration number and schema names require implementation review.
- **Mobile:** team browse/create, invitations, and roster flows use the reviewed API contract.
- **Security/privacy:** creator-license management uses the separate super-admin authority spec; external rank evidence still requires an authorized provider or documented review.
- **ADR:** no ADR revision is needed for this slice under the accepted modular-monolith ADR.

## Acceptance evidence

| ID | Required evidence |
|---|---|
| AC-02 | H2 test accepts an invitation into one active team, then verifies accepting another same-activity team invitation returns `409` without changing the existing membership or accepting the second invitation; PostgreSQL-backed invariant evidence is still required |
| AC-03 | H2 integration test proves one user can hold football and CS2 memberships simultaneously |
| AC-04 | H2 tests cover no-license rejection, Gold-I creation, and audited grant/revocation |
| AC-05 | H2 tests cover successful owner membership and transaction rollback after a membership uniqueness failure |

PostgreSQL-backed uniqueness and concurrency validation is required before the Stage C exit gate; H2 test evidence is not sufficient by itself for the roadmap exit.

## Open decisions

1. Secure bootstrap and operational review of the initial `SUPER_ADMIN` assignment.
2. PostgreSQL concurrency verification for the user/activity membership invariant.
3. Whether pending team membership should reserve the activity-exclusive membership slot.
4. How profile rank and verification are sourced for Gold I eligibility.
