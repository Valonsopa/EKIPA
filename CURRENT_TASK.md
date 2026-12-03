tasks/T04.md
T04 — Competition: ratings, disputes, seasons, tournaments and referees
RECOMMENDED_AI: claude claude-opus-5-5, xhigh reasoning

# T04 - Competition: ratings, disputes, seasons, tournaments and referees

Status: Not started | Completion: 0% (0/5 gates)

Recommended AI: claude claude-opus-5-5, xhigh reasoning

- [ ] AUTO: Server tests prove that a verified ranked result changes ratings exactly once, even when it is submitted, confirmed or retried in parallel (Testcontainers PostgreSQL), and that a dispute freezes rating changes until it is resolved (AC-14, AC-15); `npm test` passes
- [ ] AUTO: Server tests cover seasons (start, end, rating reset or decay rules) and tournaments with group stage and knockout brackets: seeding, byes, tie-breakers, advancement and standings (AC-16); `npm test` passes
- [ ] AUTO: Server tests cover referee assignment and permissions: only the assigned referee or organiser can confirm a result (AC-17); `npm test` passes
- [ ] AUTO: Mobile Jest tests render the bracket and standings views from fixture data, including byes and a completed knockout round; `npm test` passes
- [ ] HUMAN: Create a test tournament with groups and a knockout stage, enter results (including one disputed result), and confirm that the bracket, standings and ratings update the way you expect

## Objective
Build the competition layer. Verified results change player and team ratings exactly once. Results can be disputed. Ratings run in seasons. Organisers can run tournaments with groups and knockout brackets, and assign referees to games (AC-14 to AC-17).

## Notes for the builder
- Use an idempotency key or unique constraint per result, so ratings are applied once. Keep a rating history table (an audit trail) instead of overwriting values in place.
- Keep the rating algorithm in a pure, well-tested class (Elo-style, per activity, matching the per-activity ranks from V15). Document the formula in a `docs/` ADR.
- Keep bracket generation (groups, round-robin, knockout seeding, byes) as pure functions with table-driven tests.
- Disputes: state machine `OPEN -> UNDER_REVIEW -> RESOLVED/REJECTED`. Only a resolved result affects ratings.
- New migrations get the next numbers. Update `openapi.yaml` and i18n (sq, mk, en).
- Mobile: add tournament list, detail, bracket and standings screens, using the sport theme.
- Update AC-14 to AC-17 in `docs/IMPLEMENTATION_STATUS.md`.
