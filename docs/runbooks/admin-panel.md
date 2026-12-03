# Admin panel (T07)

The admin site (`apps/admin`) lets staff run the platform without touching the database. Every page needs an EKIPA
account with the `MODERATOR` or `SUPER_ADMIN` role (granting a role: `super-admin-bootstrap.md`). The API checks the
role on every request; the site keeps the API tokens in HttpOnly cookies and only forwards checked requests.

## Running it locally

1. Start PostgreSQL and the API (see the README): `docker compose -f infra/docker-compose.yml up -d`, then
   `mvn -Dspring-boot.run.profiles=dev -f services/api/pom.xml spring-boot:run`.
2. Start the admin site: `npm run dev --workspace @ekipa/admin` (set `EKIPA_API_URL` if the API is not on
   `http://localhost:8080`), and open `http://localhost:3000/dashboard`.

## Pages

| Page | What staff can do |
| --- | --- |
| `/dashboard` | See whether the API is UP and the counts that need attention: suspended and muted users, open reports and appeals, pending account deletions, open posts, upcoming matches, active tournaments, open result disputes. |
| `/users` | Search by username, name or user id (super admins also by email; only super admins see email addresses). Filter by status (active, muted, suspended, deleted) and role. Open a user to see their activities, counts and full moderation and admin history. Suspend (reason and 1 to 8760 hours) or restore (reason). |
| `/content` | Search "Looking to Play" posts by text or author, filter by status and activity, and remove a post with a reason. A removed post is closed, its pending invitations are cancelled, and its author cannot reopen it. |
| `/matches` | Search casual matches by title or organiser, filter by status and activity, see participants, and cancel an upcoming match with a reason. |
| `/tournaments` | Search tournaments, filter by status and activity, see teams and progress, and cancel a tournament that is not completed. Nothing about a cancelled tournament can change any more (`TOURNAMENT_CANCELLED`). |
| `/moderation` | The report queue and appeals (T06). |
| `/` | Team creator licenses (super admins). |

## Rules

- Staff never act on their own account. Only a super admin can suspend or restore another staff account (PROPOSED).
- A suspension from the admin panel is the same as one from the moderation queue: the person can still read, appeal,
  manage their sessions and delete their account, and can appeal it once from the app.
- Restore lifts every active mute and suspension.
- An ended match and a completed tournament cannot be cancelled (PROPOSED).
- Lists show 50 rows per page, at most 100 (PROPOSED).

## Audit trail

Every write is stored in the same transaction as the change:

- Suspensions: the T06 moderation audit log (`moderation_actions`, action `SUSPEND`, without a report) plus a
  `user_sanctions` row, so enforcement and appeals work as for the moderation queue.
- Restoring a user, removing a post, cancelling a match or a tournament: `admin_actions` (actor, action, subject,
  person affected, reason, time). The moderation log's action list is a database CHECK without a name that cannot be
  extended the same way on H2 and PostgreSQL, so these actions have their own append-only table.

A user's page shows both logs together, newest first; post, match and tournament pages show their admin actions.

## Where this is tested

- Server: `AdminControllerTest` (H2) and `AdminPostgresTest` (real PostgreSQL) run `AdminFlowTests`: every endpoint
  answers 401 signed out and 403 without a staff role, list filters, suspend/restore with enforcement and audit,
  post removal, match and tournament cancellation, and the dashboard counts.
- Admin site: `operations-routes.test.ts` (route handlers), `operations.test.ts` (checks and sq/mk/en text) and the page
  tests for the dashboard, users, content, matches and tournaments.
- `npm run smoke-check --workspace @ekipa/admin` against a running admin site checks that every new route refuses
  signed-out and cross-origin requests.
