# Account deletion and retention (AC-25)

This is the privacy workflow behind "Delete my account" in the phone app. The code is
`services/api/src/main/java/app/ekipa/api/account/AccountDeletionService.java`; keep this document in step with its
`anonymise` method. The tests are `AccountDeletionControllerTest` (H2) and `AccountDeletionPostgresTest` (real
PostgreSQL), both running `AccountDeletionFlowTests`.

## Workflow

1. **Request.** `POST /v1/me/account-deletion` with the current password. A wrong password answers 403
   `PASSWORD_CONFIRMATION_FAILED` and changes nothing. The request is stored as `PENDING` with
   `scheduled_for = requested_at + grace period`. A second request while one is pending answers 409
   `ACCOUNT_DELETION_ALREADY_REQUESTED`.
2. **Grace period.** During the grace period the account works normally, so the person can sign in and change their
   mind. This includes a suspended account: the deletion path stays open while suspended. `GET /v1/me/account-deletion`
   shows the state and the date.
3. **Cancellation.** `DELETE /v1/me/account-deletion` sets the request to `CANCELLED`. Cancelling is possible up to
   the moment the job carries the request out, and a cancelled request is never carried out. A new request starts a
   new, full grace period.
4. **Execution.** A scheduled job (`processDueDeletions`) looks for `PENDING` requests whose `scheduled_for` has
   passed. It anonymises each account in its own transaction, locking the user row and claiming the request only if it
   is still `PENDING` and due. Running the job twice, or at the same moment as a cancellation, is therefore harmless.
   If one account fails, it stays `PENDING`, the failure is logged, and the next run retries it.
   The request is then marked `COMPLETED`.

### Settings

| Environment variable | Default | Meaning |
| --- | --- | --- |
| `APP_ACCOUNT_DELETION_GRACE_PERIOD` | `P30D` | ISO-8601 duration between the request and the deletion. **PROPOSED** value. |

The job runs every hour (`app.account-deletion.check-ms: 3600000` in `application.yml`; PROPOSED). The
deletion can therefore happen up to one hour after `scheduled_for`.

## Why anonymise instead of deleting the user row

Matches, rosters, tournament fixtures, results, disputes, ratings and moderation records all refer to the account by
its id. If the row were deleted, those records would either be cascaded away, which changes other people's history,
tournament tables and ratings, or would point at nothing. So the `users` row keeps its id and loses every piece of
personal data. Every other player's history and every rating stays explainable row for row. The test checks this
before and after deletion.

## What is removed or blanked

| Data | Table(s) | What happens |
| --- | --- | --- |
| Email and sign-in | `users` | The email becomes `deleted-<id>@deleted.invalid`. The password hash is replaced with a value no password can match. Verification and password-reset codes and counters are cleared. `deleted_at` is set. |
| Sessions | `user_sessions` | Every session is revoked, including ones opened during the grace period. The rows keep only token hashes and times. |
| Public profile | `player_profiles` | The username and display name become `deleted_<20 hex chars>`. City and bio are cleared. Visibility becomes `PRIVATE`, so the account is no longer found in search and can no longer be reported. |
| Sports and ranks | `player_activities`, `player_activity_ranks` | Deleted. |
| Steam / esports link | `steam_accounts`, `steam_link_attempts` | Deleted, so the SteamID64 is no longer stored. |
| Roles and rate limits | `user_roles`, `user_rate_limits` | Deleted. A deleted account can never keep the moderator or super-admin role. |
| Friends and blocks | `friendships`, `friend_requests`, `user_blocks` | Deleted in both directions. |
| "Looking to Play" posts | `availability_posts`, `availability_invitations` | Deleted (posts by the person, and invitations sent or received). |
| Upcoming casual matches | `matches`, `match_participants`, `match_waitlist`, `match_invitations` | Upcoming matches the person organised are cancelled. The person leaves other upcoming matches, waitlists and invitations. A match that was full reopens. |
| Casual squads | `casual_squads`, `casual_squad_members` | The person leaves every squad. Squads they owned are cancelled. A full squad reopens. |
| Official teams | `official_teams`, `official_team_memberships`, `official_team_invitations` | The person leaves every team. Ownership passes to a captain, or otherwise to the longest-standing member (PROPOSED rule). A team with nobody left is archived. Pending invitations from or to the person are cancelled. |
| Team creator licence | `team_creator_licenses` | Revoked. The audit events stay (see below). |

## What is kept, and why

The rows below stay, but they point only at the anonymised account. Wherever another person sees them (tournament
pages, leaderboards, rosters), they show the `deleted_…` placeholder, never the old username.

| Data | Table(s) | Why it is kept |
| --- | --- | --- |
| Past casual matches and their participants, and informational results | `matches` (past), `match_participants` (past), `casual_match_results` | These are the shared history of the other players in the same matches. |
| Team matches, rosters, check-in tokens, no-show reports | `team_matches`, `team_match_roster`, `team_match_check_in_tokens`, `team_match_no_show_reports` | They record who played and who did not turn up. The no-show reports are a safety record for the other teams. |
| Team availability published for a team | `team_availability` | It belongs to the team, which lives on. |
| Tournaments, registrations, fixtures, results, disputes | `tournaments`, `tournament_teams`, `tournament_fixtures`, `fixture_results`, `result_disputes` | Standings, brackets and champions must not change for other teams (AC-16). |
| Ratings and the rating audit trail | `competitor_ratings`, `rating_changes` | Every stored rating must stay explainable by its audit trail (AC-14). Removing one person's rows would break the team ratings and the history of opponents. |
| Licence and role audit events | `team_creator_license_events` | An administrative audit trail of who granted or revoked what. |
| Moderation records | `moderation_reports`, `moderation_actions`, `user_sanctions`, `moderation_appeals` | A safety and accountability record (AC-19): what was reported, who decided, and why. It also stops a sanctioned person from wiping their record by deleting and re-registering. The free text in report `details` and appeal `message` is kept for the same reason. Apart from the people involved in the case, only moderators and super admins can see it. |
| The deletion request | `account_deletion_requests` | It shows that the deletion was requested and carried out, and when. |

Not linked to any account: `phone_otp_challenges` is keyed by phone number, holds only a code hash and expires within
minutes. `steam_openid_nonces` holds single-use Steam nonces. The `users` table has no phone column.

## Open points for the person and legal review

- The 30-day grace period, the hourly job and the team-ownership rule are PROPOSED values.
- How long the kept moderation free text stays (it has no expiry today) needs a retention decision during the legal
  review.
- Known limitation: in a tournament or team match that is still running, the deleted account can remain the
  organiser or the assigned referee. Its sessions are revoked, so it can no longer submit or confirm results there.
  Fixtures that only it could confirm wait for a super admin. Past history is unaffected.
- Backups are outside this workflow. Their retention period must be set when hosting is chosen.
