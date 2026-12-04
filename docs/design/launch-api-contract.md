# Launch-polish API contract (shared by the server, phone app and admin work)

This is the agreed shape of the server changes made on the `launch-polish` branch, so the phone app can be built against it while the server is changed. `packages/contracts/openapi.yaml` is the final authority once updated; if the server work must deviate from this file, it updates this file too.

## 1. Every error has a machine-readable code

Every non-2xx response is an RFC 7807 `ProblemDetail` with a `code` string (the `ErrorCode` enum name). No user-facing endpoint may answer with a bare `ResponseStatusException` without a code.

Bean-validation failures answer `400` with `code: "VALIDATION_FAILED"` and
`fieldErrors: [{ "field": "<request field name>", "code": "<REQUIRED|TOO_SHORT|TOO_LONG|INVALID_FORMAT|INVALID>" }]`.

Codes the phone app maps to specific messages (others fall back to a message chosen by HTTP status):

| Code | Status | When |
|---|---|---|
| `VALIDATION_FAILED` | 400 | see above |
| `UNAUTHENTICATED` | 401 | missing or expired session |
| `EMAIL_NOT_VERIFIED` | 403 | sign-in or an action by a user who has not verified the email |
| `INVALID_CREDENTIALS` | 401 | wrong email or password |
| `EMAIL_TAKEN` / `USERNAME_TAKEN` | 409 | registration |
| `FORBIDDEN` | 403 | not allowed (not owner, not captain, blocked) |
| `NOT_FOUND` | 404 | |
| `RATE_LIMITED` | 429 | with `Retry-After` header |
| `TEAM_CREATOR_LICENCE_REQUIRED` | 422 | creating an official team without an admin-granted creator licence or the required rank |
| `ACTIVITY_NOT_ON_PROFILE` | 422 | team/squad/match for a sport the user has not added to the profile |
| `TEAM_NAME_TAKEN` | 409 | duplicate official team name |
| `MATCH_FULL` | 409 | joining a full match (waitlist instead) |
| `MATCH_STARTED` | 409 | joining/leaving after start |
| `CONFLICT` | 409 | other state conflicts |

## 2. Official team creator eligibility, before the form

`GET /v1/teams/creator-eligibility` → `200 { "eligible": boolean, "reasons": ["EMAIL_NOT_VERIFIED" | "TEAM_CREATOR_LICENCE_REQUIRED" | "NO_ACTIVITY_ON_PROFILE"] }`

The phone app calls it when the Teams screen opens and, when not eligible, shows what to do instead of the create form (e.g. "You need a team-creator licence. Ask an EKIPA admin, or reach Gold I in ranked matches.").

## 3. Matches carry a place and a format

`POST /v1/matches` accepts, in addition to today's fields: `city` (string, 2–60, optional), `place` (string, max 120, optional — venue or pitch name, free text), `venueId` (UUID, optional, a venue from `/v1/venues`), `format` (string, optional, `^[0-9]{1,2}v[0-9]{1,2}$`, e.g. `5v5`). The start time is any time from 15 minutes to 30 days ahead.

The `Match` response adds `city: string|null`, `place: string|null`, `venueId: string|null`, `format: string|null`.

`GET /v1/matches` adds optional filters `city`, `from`, `to` (ISO-8601 instants) and `openOnly` (boolean). Results are ordered by `startAt` ascending. Home uses `from=now&to=end of today` + the user's profile city.

## 4. Search

Unchanged request. The phone app, not the server, starts every filter at "All", only shows the play-mode filter when the result type is "Looking to play", and on zero results offers to clear filters one by one.

## 5. Development seed data (dev profile only)

`services/api/src/main/resources/db/dev-seed/` gets repeatable seed data: verified players in Tirana, Prishtina and Skopje with sports on their profiles, open "looking to play" posts, and open matches today and tomorrow with places and formats, so search, Home and Matches are never empty on a fresh dev database. The seeded accounts' password is documented in `docs/runbooks/` (dev only, never a real password).

## 6. As implemented on the server (differences and additions)

`packages/contracts/openapi.yaml` is updated and is the reference. Where the server differs from or adds to sections
1 to 5:

- **Error codes.** All codes are listed in `ErrorProblem.code` in the OpenAPI file (a server test keeps it complete).
  When no specific code applies, the server sends the generic code of the status: `BAD_REQUEST`, `UNAUTHENTICATED`,
  `FORBIDDEN`, `NOT_FOUND`, `METHOD_NOT_ALLOWED`, `CONFLICT`, `UNSUPPORTED_MEDIA_TYPE`, `UNPROCESSABLE`,
  `RATE_LIMITED`, `SERVICE_UNAVAILABLE`, `INTERNAL_ERROR`. Added specific codes: `VERIFICATION_CODE_INVALID` (400),
  `RESET_CODE_INVALID` (400), `MATCH_TIME_INVALID`, `MATCH_START_TOO_SOON`, `MATCH_START_TOO_FAR` (422),
  `MATCH_TIME_CONFLICT` (409). The existing `TEAM_MEMBERSHIP_EXISTS` (409) is used when the user already belongs to
  an official team for the activity.
- **Rate limits.** Per-user action limits answer `RATE_LIMITED` with `Retry-After`. Sign-in and one-time-code limits
  keep their existing code `TOO_MANY_ATTEMPTS` (also 429 with `Retry-After`); the app should treat both alike.
- **Query-parameter checks** (search text 2 to 50 characters, unsupported locale, city filter too long, venue page
  size) now answer `VALIDATION_FAILED` with `fieldErrors` naming the parameter (`q`, `locale`, `city`, `page`,
  `size`). A malformed path or query value (e.g. a non-UUID id, a bad `from`) is `VALIDATION_FAILED` too. A body that
  is not readable JSON, or has an unknown property, is `VALIDATION_FAILED` with field `body` or the property name.
- **`EMAIL_NOT_VERIFIED` when creating an official team stays 422** (it was 422 before; sign-in uses 403). The app
  maps the code, not the status.
- **Registration** answers `EMAIL_TAKEN` or `USERNAME_TAKEN` (409). Sign-in answers `INVALID_CREDENTIALS` (401) for
  an unknown email or a wrong password, and `EMAIL_NOT_VERIFIED` (403) only after a correct password.
- **New endpoint `POST /v1/auth/resend-verification`** `{email}` → `202 {accepted, debugVerificationCode?}`. Same
  answer for unknown, verified and too-early requests (at most one new code per minute per account); counted against
  the account-recovery limit per client address. The dev and test profiles return the code like registration.
- **`GET /v1/teams/creator-eligibility`** also accepts `?activity=<slug>` and returns `activitySlugs`, the profile
  activities a team can be created for now (empty when not eligible).
- **Matches.** `GET /v1/matches` orders by `startAt` ascending, with matches that have already ended (only the
  caller's own or joined ones are returned) last. `to` must be after `from`. A `venueId` must be an active venue;
  with a venue and no `city`/`place`, the venue's city and name are stored. The start window (15 minutes to 30 days)
  is configurable with `app.match.min-start-lead` and `app.match.max-start-ahead`.
- **Dev seed.** Players, posts and matches are in `db/dev-seed/afterMigrate__dev_players_posts_matches.sql`, a Flyway
  `afterMigrate` callback (not a repeatable `R__` migration), so it runs on every dev start-up and keeps posts and
  matches in the near future. Accounts and password: `docs/runbooks/dev-seed-accounts.md`.
