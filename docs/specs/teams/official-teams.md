# Official teams

- **Feature ID:** `official-teams`
- **Status:** `proposed`
- **Roadmap:** Stage C
- **Acceptance criteria:** AC-02, AC-03, AC-04, AC-05
- **Implementation:** Not implemented

## Summary

This slice defines official team creation and membership behavior. It is distinct from casual squads, casual matches, team availability, and tournament organizations.

The repository currently documents these acceptance criteria but contains no official-team entity, API, migration, mobile flow, or test evidence. Casual squads are implemented separately and do not confer official-team membership or exclusivity.

## Actors

- Authenticated eligible user acting as captain
- Authenticated player joining or viewing a team
- EKIPA API
- Optional licensed-rank authority or review process; no integration exists yet

## Requirements

### AC-02: One active official team per activity

A user must not hold active membership in a second official team for the same activity. AC-02 defines active official-team membership, while the status model must distinguish pending/draft team creation and later activation. A conflicting create or join operation must return HTTP `409`.

The product specification allows a user to belong to no more than one active official team per activity. The exact lifecycle states and activation thresholds must be defined in the approved contract and migration; there is currently no team status model.

### AC-03: Official team membership across activities

The same user may join official teams for different activities. The invariant is per activity, not global.

### AC-04: Rank eligibility and licenses

Official-team creation requires the captain to have Gold I or higher rank in the activity, or an active admin-granted team-creator license. The captain must also be verified, eligible, and not suspended. A below-Gold-I captain without a license must be rejected with an eligibility reason.

The license type, issuer, verification lifecycle, expiry/revocation process, and rank source are unresolved product/security decisions. No external rank or license integration is implemented.

The spec must not assume that a profile rank, a mock rank, or a licensed flag is production evidence.

### AC-05: Atomic captain team creation

Creating an eligible Gold I and verified captain's pending team and that captain's membership must complete atomically. An eligible captain covered by an approved license is a separate, explicitly licensed path. A failure in one operation must roll back both, and the team must not exist without its captain membership.

The membership and team creation states must be enforced under transactions and database constraints. A pending team is not yet an active team for AC-02 unless the approved lifecycle says otherwise.

### Cross-cutting requirements

- Authentication and object-level authorization are required.
- Reciprocal block behavior must be considered for roster invitation and discovery flows, but this spec does not implement invitations.
- Activity and format data comes from the existing localized catalog.
- Privacy and rank/verification fields remain protected under the existing profile rules.
- Behavior must be localized in mobile UI later, but this specification adds no mobile implementation.

## Non-goals

- Team versus team match rules
- Team/tournament invitations
- Roster roles beyond captain and member unless later approved
- Tournament fixtures or rankings
- External license verification
- Unified team search
- Replacing casual squads or casual matches

## Architecture gate

- **Repository decision:** remain in the Spring Boot modular monolith under an independent team domain module.
- **Consistency:** team membership uniqueness and captain membership must be transactionally and database-enforced.
- **Contract:** `packages/contracts/openapi.yaml` must gain team paths/schemas and status codes before implementation. No team contract is currently present.
- **Database:** Flyway migration and constraints are required; migration number and schema names require implementation review.
- **Mobile:** no team screens or API types should be added until backend contract slices are approved.
- **Security/privacy:** license evidence and rank/verification fields require an authority model and legal/provider review where external verification is involved.
- **ADR:** no ADR revision is needed for this slice under the accepted modular-monolith ADR.

## Acceptance evidence

| ID | Required evidence |
|---|---|
| AC-02 | Integration test proves create/join conflict in the same activity returns `409` and leaves no partial membership |
| AC-03 | Integration test proves separate-activity official memberships are allowed |
| AC-04 | Integration test covers below-Gold-I with and without a valid license; production license source remains gated |
| AC-05 | Integration test proves team plus captain membership is atomic, including rollback on failure |

PostgreSQL-backed uniqueness and concurrency validation is required before the Stage C exit gate; H2 test evidence is not sufficient by itself for the roadmap exit.

## Open decisions

1. License authority, schema, expiry, and revocation process.
2. Official-team lifecycle states and when membership becomes active.
3. Whether the approved team-creation contract can be added now or needs a separate contract slice.
4. Roster roles and invitation workflow.
5. How profile rank and verification are sourced for Gold I eligibility.
