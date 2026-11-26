# Organizer-verified match attendance

- **Feature ID:** `match-attendance-checkin`
- **Status:** `implemented; production gates remain`
- **Roadmap:** Stage C, match lifecycle
- **Owners:** Match organizer and confirmed participants
- **Source:** Product specification sections 02, 07, 17, and 20

## Summary

Allow a match organizer to view the confirmed roster and record attendance for each participant during the scheduled match window. This pilot flow records organizer verification; it is not QR or identity verification.

## Actors

- Match owner verifying attendance at an in-person match
- Confirmed match participants
- EKIPA API and relational database

## Source and current implementation

- Matches and confirmed participant rows are in `services/api/src/main/java/app/ekipa/api/match/MatchService.java` and migration `V9__casual_matches.sql`.
- Before this feature, the API had no participant roster or attendance state.
- The product specification calls for short-lived venue QR or referee check-in, and for captain confirmation in online esports. QR issuance, referee assignments, online captain confirmation, and ranked fixtures do not yet exist.

## Requirements

### Functional requirements

1. The owner can list the confirmed participants of their match, including whether and when each was checked in.
2. The owner can mark a confirmed participant as checked in only during the scheduled match window and while the match is not cancelled.
3. Check-in is idempotent and preserves the original timestamp and actor.
4. A participant cannot inspect or modify the organizer's attendance roster through these endpoints.
5. Unknown matches, non-owned matches, and non-participants return non-revealing not-found responses.

### Non-functional requirements

1. Privacy: attendance roster is visible only to the match owner.
2. Security: authenticate all endpoints and enforce match ownership server-side.
3. Consistency: serialize check-in against match cancellation by locking the match row in the same transaction.
4. Localization: attendance labels are localized in sq/mk/en.
5. Observability: persist check-in time and organizer identity; never log the roster.

### Non-goals

- QR/token generation, referee assignment and permissions, or online esports captain attestation
- Ranked eligibility, sanctions, automated no-show reports, or identity verification
- Editing attendance or recording a reason

## Acceptance criteria

| ID | Scenario | Expected result | Evidence required |
|---|---|---|---|
| AC-MCI-01 | Owner opens attendance roster | Confirmed participants are returned in join order, with check-in state | API integration test |
| AC-MCI-02 | Owner checks in a participant during the match | Attendance and actor/time are persisted; duplicate request preserves first check-in | API integration test |
| AC-MCI-03 | Non-owner requests roster or check-in | Generic 404; attendance state is unchanged | API integration test |
| AC-MCI-04 | Match is before/after its scheduled window or cancelled | Check-in is rejected with 409 | API integration test |
| AC-MCI-05 | Owner uses match screen | Roster can be opened and participants checked in with localized status | Mobile typecheck and Android export |

## Architecture gate

- API contract impact: add owner-only `GET /v1/matches/{id}/participants` and `POST /v1/matches/{id}/participants/{participantId}/check-in`.
- Database/migration impact: add nullable check-in time and actor to `match_participants`; require both fields to be null or both set.
- Transaction/invariant impact: lock the owned match row before checking its state and writing attendance.
- Mobile impact: add owner-only attendance controls to an active match card.
- Privacy/security impact: participant identity and attendance are returned only to the owner.
- External dependencies and gates: none for the manual organizer flow. QR/referee confirmation remains unimplemented.
- ADR impact: none.

## Contract notes

Only the match owner may access the roster/check-in endpoints. Check-in is accepted from scheduled start through scheduled end, inclusive.

## Verification

- `mvn -B -f services/api/pom.xml -Dtest=MatchControllerTest test`
- `npm run typecheck`
- `npm run export:android --workspace @ekipa/mobile`

## Risks and open decisions

- The owner marks attendance manually; this does not prove a participant's physical presence. Use a short-lived venue QR or assigned-referee flow before treating attendance as independently verified.
- PostgreSQL concurrency validation remains required before production.

## Implementation status

- Code: implemented; owners can open a confirmed roster and idempotently check in participants during the scheduled match window.
- Tests: `MatchControllerTest` passes (12 tests, including owner-only access, pre-start/cancelled rejection, actor/time persistence, and idempotency); mobile typecheck and Android export pass.
- Contract: owner-only roster and check-in paths documented in OpenAPI; YAML parsing passes.
- Migration: V18 adds checked-in timestamp/actor with a database consistency constraint; all 18 migrations run in H2 PostgreSQL compatibility mode.
- Status document: updated; PostgreSQL concurrency, QR/referee assignment, and online captain confirmation remain gates.
