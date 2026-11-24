# Match time conflict prevention

- **Feature ID:** `match-time-conflicts`
- **Status:** `implementing`
- **Roadmap:** Stage C, match lifecycle
- **Owners:** Match organizer and player
- **Source:** Product specification sections 06 and 07

## Summary

Prevent a user from becoming a confirmed participant or organizer in overlapping casual matches. A participant may remain on a waitlist for an overlapping match because waitlisting does not reserve a place.

## Actors

- Match owner creating a casual match
- Player joining a match, accepting a match invitation, or accepting a waitlist offer
- EKIPA API and relational database

## Source and current implementation

Casual matches and `match_participants` are implemented in `services/api/src/main/java/app/ekipa/api/match/MatchService.java` and migration `V9__casual_matches.sql`. Existing capacity changes lock a match row and commits participant membership transactionally. The current flow does not check whether that user already participates in an overlapping match.

## Requirements

### Functional requirements

1. A match owner cannot create a match whose time window overlaps another non-cancelled match where they are a participant.
2. A user cannot join, accept an invitation to, or accept a waitlist offer for a match whose time window overlaps another non-cancelled match where they are already a participant.
3. Reject conflicts with HTTP `409`; do not add membership or consume/cancel a pending invitation or waitlist offer.
4. Time windows overlap when the existing start is before the candidate end and the existing end is after the candidate start. End-to-start adjacency is allowed.
5. Waitlisting does not reserve a confirmed participation slot and therefore does not trigger this conflict check. Leaving a match releases the participation.
6. Cancelled matches do not create time conflicts.

### Non-functional requirements

1. Privacy: conflict errors must not reveal other match titles, owners, or details.
2. Security: perform the check only after normal authentication, visibility, and eligibility checks.
3. Consistency: serialize a user's participation writes and evaluate the overlap in the same transaction as the write.
4. Localization: no new user-facing copy is added in this API-only slice.
5. Observability: use the existing API conflict response; do not log personal match details.

### Non-goals

- Venue booking conflicts or location checks
- Ranked matches or competition fixtures
- Preventing users from joining multiple waitlists
- Mobile UI changes

## Acceptance criteria

| ID | Scenario | Expected result | Evidence required |
|---|---|---|---|
| AC-MTC-01 | Owner creates overlapping matches | Second creation returns `409` and no second match is persisted | API integration test |
| AC-MTC-02 | Participant joins an overlapping match | Join returns `409`; existing participation remains unchanged | API integration test |
| AC-MTC-03 | User accepts overlapping invitation or waitlist offer | Response returns `409`; invitation/offer and existing participation remain intact | API integration tests |
| AC-MTC-04 | Match windows are adjacent, cancelled, or waitlisted | Adjacent and cancelled cases are allowed; waitlist is not treated as participation | API integration tests |
| AC-MTC-05 | Parallel joins into overlapping matches | At most one participation is committed | PostgreSQL concurrency test before production |

## Architecture gate

- API contract impact: no new resource; the existing `409` conflict response applies.
- Database/migration impact: no new table is required. Lock an existing user row to serialize writes for that user.
- Transaction/invariant impact: lock order remains match row, then user row for join/accept flows; creation locks the user row before checking and inserting.
- Mobile impact: none; existing error handling presents conflict responses.
- Privacy/security impact: return a generic conflict message without details of the conflicting match.
- External dependencies and gates: PostgreSQL concurrency validation is required before claiming production readiness.
- ADR impact: none; this uses the existing modular monolith and transaction approach.

## Contract notes

`packages/contracts/openapi.yaml` already documents `409` responses for match creation/join/invitation flows. Confirm these remain present; no schema change is expected.

## Verification

- `mvn -B -f services/api/pom.xml -Dtest=MatchControllerTest test`
- Full API verify before committing.
- PostgreSQL concurrency verification remains a release gate while local Docker is unavailable.

## Risks and open decisions

- H2 tests cannot establish PostgreSQL row-lock behavior under concurrent requests.

## Implementation status

- Code: match owners and players are checked transactionally across create, join, invitation acceptance, and waitlist-offer acceptance; waitlists do not reserve participation.
- Tests: H2 integration coverage passes for overlaps, adjacency, cancelled matches, invitation/offer preservation, and concurrent overlapping joins.
- Contract: `409` responses document generic time-conflict outcomes.
- Migration: not required.
- Status document: records the implementation and keeps PostgreSQL concurrency as an open production gate.
