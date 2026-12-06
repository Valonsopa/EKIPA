# Repository audit: Social and Competitive Platform upgrade (T09)

- **Date:** 2026-12-06
- **Branch / commit audited:** `launch-polish` at `459f247` (the same commit as `main`, pushed 2026-12-05)
- **Method:** source inspection with `grep` and file reads against the claims in the product plan (`EKIPA_Social_Competitive_Upgrade_Plan.docx`, prepared 2026-12-06 against tree `459f247e…`). The app was not run for this audit. Test results are in [baseline.md](baseline.md).
- **Rule:** nothing here is implementation evidence. "Verified" means checked in code, a migration or a file in this run.

## 1. Plan claims checked against the repository

| Plan claim | Result | Evidence |
|---|---|---|
| Latest migration is V30 | **Confirmed** | `services/api/src/main/resources/db/migration/` has 30 files, last `V30__date_of_birth.sql`. The next free version is **V31**. |
| No messaging module | **Confirmed** | No `conversation`, `websocket`, `device_token`, `player_xp`, `media_asset` or `countries` match in `services/api/src/main` (Java, SQL, YAML). Backend packages: account, admin, auth, availability, block, catalog, error, esports, identity, match, moderation, observability, profile, ratelimit, rating, search, security, squad, team, teammatch, tournament, venue. |
| No XP, media, push, notifications | **Confirmed** | Same search. |
| No public player profile route | **Confirmed** | No `GET /v1/players/{id}`. `ProfileController` serves only the signed-in user (`GET /v1/profile`). Mobile `Route` type in `apps/mobile/src/app/AppContext.tsx` has no `playerProfile`. |
| Three pilot cities hardcoded | **Confirmed** | `apps/mobile/src/lib/cities.ts`: `CityId = "tirana" \| "prishtina" \| "skopje"`. Server stores city as free text (`player_profiles.city VARCHAR(120)`, `venues.city VARCHAR(120)`, `matches.city VARCHAR(60)`). There is no `country` column anywhere. |
| Bio limit mismatch 500 vs 280 | **Confirmed, and worse than stated** | See conflict C1. |
| Leaderboard has no country filter | **Confirmed** | `RatingController.leaderboard` takes `activitySlug` (required) and `subjectType`; no scope parameter. |
| `SettingsScreen` only language and visibility | **Not re-verified** | Not opened in this audit; T16 must check. |
| Availability API exists, no Home toggle | **Partly confirmed** | `AvailabilityController` has create, list, matches, patch, invite and invitation accept/decline/cancel. `HomeScreen` has only a "Looking to play" shortcut that opens the `lookingToPlay` route. Maximum availability window is 7 days (`AvailabilityService.MAX_DURATION`). |
| Shared `MatchRow`, `PlayerRow`, `Avatar` in `theme/ui/rows.tsx` | **Confirmed** | File exists; initials helper at `rows.tsx:320`. |
| `theme/motion.ts` has `useOpacityLoop` and reduced motion | **Confirmed** | `useOpacityLoop(minOpacity, duration, enabled)` and `useReducedMotion()`. |
| Existing session revocation, account deletion, blocking, reporting | **Confirmed** | `ProfileController` `GET /sessions` and `DELETE /sessions/{id}`; `AccountDeletionService`; `BlockService`; `moderation` package. |

## 2. Completed, partial, missing, externally blocked

| Area | State | Notes |
|---|---|---|
| Auth, registration, sessions | Complete | Includes date of birth since V30 (stored, never returned). |
| Friends, blocks, reports | Complete | `SocialGraphController` covers request, accept, decline, cancel, list, unfriend and blocks. |
| Player search | Partial | Honours profile visibility (`PUBLIC` or `FRIENDS`) and blocks. Searches name, username and city; no country. Opens no profile. |
| Looking to Play | Partial | Server and a list screen exist. No Home toggle, no quick session, no friends-ready view. |
| Profiles | Partial | Display name, city, bio, locale, visibility, activities and ranks only. |
| Settings | Partial | See table above. |
| Ratings and leaderboard | Partial | Elo per activity and season. Players appear by username. No scopes, no UI podium. |
| Official teams, tournaments, team matches, check-in | Complete (human checks open) | Per `IMPLEMENTATION_STATUS.md`. |
| Geographic catalog | Missing | |
| Portraits and media | Missing | Needs storage and segmentation providers (external). |
| XP | Missing | Needs owner approval of values. |
| Messaging, notifications, push | Missing | Push needs Expo/FCM/APNs credentials and a real device (external). |
| Match photography | Missing | Photos exist in `apps/mobile/assets/sports/*.jpg` and were reused for the welcome wallpaper; licence record is in `docs/specs/mobile-sport-theme-redesign` only. |

## 3. Conflicts and defects found

**C1. Bio length: the app lets people type text the server refuses (confirmed bug).**
`BIO_MAX = 500` in `apps/mobile/src/profile/ProfileSubScreens.tsx:69` and the help text says "Up to 500 characters" in all three languages (`packages/i18n/src/index.ts`, `bioHelper`). The server accepts 280 (`ProfileUpdateRequest` `@Size(max = 280)`, column `bio VARCHAR(280)` in V2, OpenAPI `maxLength: 280` at the profile-update schema). A bio of 281 to 500 characters passes the phone check and fails on save. OpenAPI also carries `maxLength: 500` on other fields (lines ~2217, 2952 to 4279), which belong to other resources and are not this bug. Resolution is decision D5 below. Until decided, T12 owns the fix; nothing is changed in T09.

**C2. City is free text on the server but a closed list on the phone.** The phone recognises only three cities and spellings (`cities.ts` aliases). A profile city typed in any other way is shown as given but cannot be used for Home or filters. Search, venues, matches, team availability and profiles each store their own city string. T11 must give one catalog and migrate all of them together.

**C3. Time zones.**
- The phone formats every date in `Europe/Skopje` (`apps/mobile/src/lib/time.ts:8`). That is correct for North Macedonia, Albania and Kosovo (same offset), and wrong for any other country the catalog adds.
- Almost every timestamp column is `TIMESTAMP WITH TIME ZONE` (113 of 116). **The exception is `phone_otp_challenges`** (V20: `expires_at`, `requested_at`, `updated_at` are plain `TIMESTAMP`). Not a defect today (values are written from one clock) but it should be noted before any time-based logic touches it.
- No explicit JVM or database time-zone setting was found in `application*.yml`, the API Dockerfile or `infra/`. The server relies on `Clock` instants, which is safe, but "day" and "week" boundaries for XP (T17) and availability expiry (T15) have no defined rule yet. Decision D6.

**C4. Duplicated or parallel lists that must change together.**
- City names: `cities.ts` (ids, server names, aliases), `packages/i18n` `cities` block, and free text in four tables.
- Visibility values `PUBLIC / FRIENDS / PRIVATE` exist twice: profile visibility (string column) and `AvailabilityVisibility` (enum). They are consistent today but are separate sources.
- Bio limit in four places (phone constant, i18n text, Java annotation, SQL column, OpenAPI).

**C5. Privacy review (no leak found; items to protect).**
- `ProfileResponse` (own profile) and `PlayerSearchResponse` do not contain email, phone or date of birth. `dateOfBirth` appears only under `auth/` (registration). Keep it that way when T12 and T14 add fields.
- `PlayerSearchResponse` returns `bio`, `city` and `locale` for visible players. `locale` is not needed by a viewer; T14 should drop it from the public shape.
- Leaderboard entries show the player's **username**, not display name, and exclude blocked pairs (`LeaderboardService` uses `BlockService`). T17 must keep both.
- `AccountDeletionService` clears data from a fixed table list (`DELETE FROM <table> WHERE user_id = ?`, plus friendships, requests, blocks). **Every new table that holds personal data (portraits, XP, messages, device tokens, notifications, settings) must be added to that list and to its test**, otherwise deleted accounts leave data behind.

**C6. Stale documentation.**
- `docs/IMPLEMENTATION_STATUS.md` checkpoint (line 17) says "54 integration tests" and "Flyway migrations run through version 17". There are now 30 migrations and 68 Java test classes. The sentence is a historical T-record, so it is left; a dated note is added instead.
- `PLAN.md` says "about 54 integration tests".
- `docs/launch-readiness.md` item 5 says icon and splash are missing and `assets/sports/*.jpg` are unused. The icon and splash now exist (green pitch ring, commit `33ec236`) and the sport photos are used by the welcome wallpaper. Item stays as a record of that day; this audit supersedes it.
- `docs/specs/README.md` indexes only four specs; the index gains this feature.
- `PLAN.md` ends at milestone T08. T09 to T22 exist as task files in `tasks/` but are not in `PLAN.md`.

**C7. Plan-internal inconsistencies to resolve before building.**
- T20 lists "achievements" notifications and T21 lists a team "achievements" section, but achievements are a backlog item (P1) and have no task. Decision D3 covers scope.
- T21 is P1 while T22 requires team chat to be tested. Team chat only exists if T18/T19 are done; the release gate must not depend on T21 beyond what ships.
- T16 includes messaging and notification controls that cannot work until T18 and T20. The spec forbids fake controls, so T16 either ships in two passes or marks those items unavailable.
- Roadmap says T09 to T11 take 1 to 2 weeks; the baseline and a geographic migration make that optimistic.

**C8. Routes.** All routes in the `Route` union are handled in `apps/mobile/App.tsx` (the `switch (route.name)`), so no route is declared without a screen. The missing route is `playerProfile` (new in T14).

## 4. Facts T10 to T22 depend on

- Next Flyway version: V31. Re-check at the start of every migration; never edit V1 to V30.
- Database tests on real PostgreSQL use Testcontainers and need Docker. **Docker is not available in this environment** (see baseline), so PostgreSQL-only tests cannot be proven here.
- Java 21 and Maven 3.9.11 are installed; Node v24.15.0.
- Team and match eligibility rules, creator licences and one-team-per-activity are covered by existing tests and must keep passing.

## 5. External blockers (cannot be solved by code alone)

Object storage and person-segmentation provider with credentials and budget (T13); Expo push project plus FCM and APNs credentials and a real device (T20); licensed sport photographs or an approval to use originals (T10); Docker for PostgreSQL tests; Android and iOS devices for human gates; legal text for terms, privacy and retention (T16, T22); store accounts (T22).
