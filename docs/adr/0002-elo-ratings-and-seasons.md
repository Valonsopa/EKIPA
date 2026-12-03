# ADR 0002: Elo ratings, seasons and verified tournament results

- **Status:** Proposed (the numbers marked PROPOSED wait for the product owner's confirmation)
- **Date:** 2026-12-03
- **Task:** T04, AC-14 to AC-17

## Context

EKIPA needs ranked competition: a result that has been verified must change ratings **exactly once**, even when the
same result is submitted, confirmed or retried several times or in parallel (AC-14). A disputed result must not
change any rating until the dispute is resolved (AC-15). Ratings run in seasons per activity, and tournaments with
group and knockout stages must produce the same fixtures and standings every time (AC-16). Only the assigned referee
or the organiser may confirm a result (AC-17).

`player_activity_ranks` (V15) already holds per-activity rank codes such as `GOLD_I`, and a `GOLD_I` rank lets a
player create an official team without a creator license. Writing Elo results into that table would quietly grant
team-creation rights, so ratings are kept in their own per-activity, per-season tables instead.

## Decision

### The formula (`rating/EloRating.java`, pure, table-tested in `EloRatingTest`)

- Expected score of A against B: `E = 1 / (1 + 10^((R_B - R_A) / 400))`.
- After a game: `change = round(K × (S − E))`, where S is 1 for a win, 0.5 for a draw and 0 for a loss.
  Rounding is half away from zero, so both sides always move by the same amount.
- **K = 32**, **base rating = 1000**, **floor = 100**. (PROPOSED)
- Teams: the home team's change is computed against the away team's rating; the away team moves by exactly the
  negative amount (zero-sum).
- Players: every member of each team when the result is verified gets a change computed from their own rating against
  the **average rating of the other team's members**, with the team's outcome. The members are recorded in the
  history, so the snapshot is auditable.
- Examples: equal teams, a win: +16 / −16. 1200 beats 1000: +8 / −8. 1000 beats 1200: +24 / −24.

### Seasons (`rating/SeasonService.java`)

- Each activity has at most one ACTIVE season, enforced by `seasons.active_activity_slug UNIQUE`. The column holds
  the slug while the season is active and NULL once it has ended. V24 starts "Season 1" for every catalog activity.
- A super admin starts a new season with `POST /v1/admin/seasons {activitySlug, name, carryOverPercent}`. That ends
  the active season and carries every rating over as `base + round((previous − base) × carryOverPercent / 100)`.
  0 % is a full reset to 1000; 100 % keeps every rating unchanged; leaving the field out uses **50 %**, a soft
  reset (PROPOSED). Each carried rating writes a `SEASON_START` row in `rating_changes`. The old season's ratings and
  history are never changed.
- `POST /v1/admin/seasons/{id}/end` ends a season without starting a new one. Until the next season starts, a result
  of that activity cannot be verified (`409 NO_ACTIVE_SEASON`), so no rating can change outside a season.
- A result counts towards the season that is active when it is verified, and `fixture_results.season_id` records that
  season.

### Exactly once (AC-14)

1. Every change to a tournament (registration, the draw, referees, scores, confirmations and disputes) first takes
   `SELECT … FOR UPDATE` on the tournament row. Changes to one tournament therefore run one after another, and each
   one sees the outcome of the one before.
2. Confirming a result that is already VERIFIED returns it unchanged. A parallel or repeated confirmation waits for
   the lock, then sees VERIFIED and changes nothing.
3. Verification locks the activity's active season row (`FOR UPDATE`), and so does a season change. All rating
   writes of one activity are therefore serialised and no update is lost. The lock order is always
   tournament → season, and season changes take activity → season, so the two never deadlock.
4. Database guards that make a second application impossible even if the code were wrong:
   `fixture_results UNIQUE (fixture_id)` and `rating_changes UNIQUE (result_id, subject_type, subject_id)`.
   These guards fail the whole transaction; the code never catches the error and carries on.
5. Ratings are never overwritten without history. `competitor_ratings` holds the current value, and `rating_changes`
   is the audit trail. The season's start value plus every recorded change always equals the stored rating; the
   tests check this after every scenario.

### Disputes (AC-15)

- State machine (`tournament/DisputeStatus.java`): `OPEN → UNDER_REVIEW → RESOLVED | REJECTED`. Nothing else is
  allowed.
- An owner or captain of either team can dispute a score while it waits for confirmation, once per result. While the
  dispute is OPEN or UNDER_REVIEW the result is DISPUTED: it cannot be confirmed and changes no rating.
- The organiser or a super admin reviews the dispute:
  - **RESOLVED** sets the final score, verifies the result and applies the ratings once. This is the only way a
    disputed result reaches the ratings.
  - **REJECTED** dismisses the dispute and changes no rating. The result goes back to waiting for the referee's or
    organiser's confirmation and cannot be disputed again. (PROPOSED)
- A result that is already verified is final and cannot be disputed.

### Tournaments (AC-16): pure draw functions (`tournament/Brackets.java`, `tournament/Standings.java`)

- **Seeding:** teams are ordered by their current season team rating (highest first), then by registration order.
- **Groups:** snake seeding. For example, 8 teams in 2 groups: A = 1, 4, 5, 8 and B = 2, 3, 6, 7.
- **Group games:** a round robin by the circle method. With an odd number of teams, one team rests in each round.
- **Standings:** 3 points for a win, 1 for a draw (PROPOSED). Tie-breakers, in order:
  1. points in the games between the tied teams (head-to-head),
  2. goal difference in those games,
  3. overall goal difference,
  4. overall goals scored,
  5. the better seed.
  
  So there is never an unresolved tie.
- **Knockout:** standard bracket order (1 v 8, 4 v 5, 2 v 7, 3 v 6, …). When the number of teams is not a power of
  two, the best seeds get byes, and two byes never meet. Knockout games cannot end in a draw (PROPOSED: enter the
  deciding score, for example after penalties).
- **From groups to knockout:** when the last group game is verified, the qualifiers are seeded with all group
  winners first, then all runners-up (A1 v B2, B1 v A2), and the bracket is written.
- **Advancement:** the winner of slot `s` moves to slot `ceil(s / 2)` of the next round, as the home team when `s`
  is odd. The final crowns the champion.

### Referees (AC-17)

- The organiser assigns a referee per fixture. The referee must be a verified user who plays for neither team.
- **Submitting a score** is allowed for the assigned referee, the organiser, or an owner/captain of either team.
  Anyone else, including a referee assigned to another fixture, gets `403 FIXTURE_OFFICIALS_ONLY`, and nothing is
  stored.
- **Confirming a score** is allowed only for the assigned referee or the organiser. Anyone else gets
  `403 RESULT_CONFIRM_FORBIDDEN`.
- **Neutrality:** whoever confirms a result or decides its dispute must play for neither team
  (`403 OFFICIAL_PLAYS_IN_FIXTURE`). This is checked at the moment of the decision, not only at assignment, so a
  referee who was assigned before the teams were known, or who joined a team later, is caught too. An organiser who
  plays in the fixture asks a neutral referee or a super admin. A referee must also not be blocked with either
  team owner.

## Consequences

- Ranked results exist only for tournament fixtures. Friendly team matches (T03) and casual matches stay unranked.
  AC-13 still holds.
- `player_activity_ranks` is unchanged. Whether Elo ratings should one day set rank codes (and so team-creation
  eligibility) is a product decision left open.
- Results of one tournament are processed one at a time, and rating changes of one activity are too. That is ample
  for the pilot. A larger scale could move to per-team locks or an outbox.
- Proof: `EloRatingTest`, `BracketsTest`, `StandingsTest` and `DisputeStatusTest` (pure, table-driven), and
  `TournamentControllerTest` / `CompetitionPostgresTest` (the flows on H2 and on real PostgreSQL).
  `RatingConcurrencyH2Test` / `RatingConcurrencyPostgresTest` cover parallel submissions, confirmations, retries and
  dispute-versus-confirm races.
