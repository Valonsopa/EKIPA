# EKIPA Social & Competitive Upgrade: plan for T09–T22 (draft, round 1)

## 1. What the project is and where it stands

**What I could read.** I could read one file: the spec `EKIPA_Social_Competitive_Upgrade_Plan` (converted to Markdown, 33 KB, prepared 6 Dec 2026, "proposed upgrade, not implemented"). I did not have the repository, `AGENTS.md`, `PLAN.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/spec-driven-development.md`, the OpenAPI file or any source. I did not run anything.

**What EKIPA is, per the spec.** It is an existing sports and esports discovery app at github.com/Valonsopa/EKIPA (branch `main`, tree snapshot `459f247e…`).
- Backend: Java 21 / Spring Boot 3 modular monolith, PostgreSQL with Flyway. Services are under `services/api/src/main/java/app/ekipa/api`.
- Mobile: Expo / React Native / TypeScript in `apps/mobile/src`.
- Admin: Next.js.
- Contracts: OpenAPI at `packages/contracts/openapi.yaml`.
- Languages: Albanian (sq), Macedonian (mk) and English (en).
- Workflow: spec-driven development plus Agent Relay. The task numbering implies T01–T08 already exist.

**What the spec's own audit says exists (source inspection only; the app was not run and tests were not run):**
- Sport themes and match discovery.
- Friend requests and player search. `SocialGraphController` supports send, accept, decline, cancel, list, unfriend and block.
- Blocking and reporting.
- Per-activity availability ("Looking to Play") API (`AvailabilityController` / `AvailabilityService`) and a profile screen for it.
- Basic Edit Profile. `ProfileUpdateRequest` takes display name, city, bio, locale and visibility.
- Basic `SettingsScreen` with only language and visibility.
- Activity ranks on `ProfileScreen`.
- `/v1/ratings/leaderboard` through `RatingController` and `LeaderboardService`. It ranks active-season ratings and has no country filter.
- Official teams, tournaments, session revocation, account deletion, Steam/FACEIT.
- Shared `MatchRow`, `PlayerRow` and `Avatar` in `theme/ui/rows.tsx`. Motion utilities in `theme/motion.ts` (`useOpacityLoop`, reduced-motion handling).
- Latest observed migration is `V30__date_of_birth.sql`.

**What the spec says is missing or wrong:**
- Country support. Mobile `cities.ts` hardcodes Tirana, Prishtina and Skopje.
- Portrait upload and processing, and the profile completion flow.
- A public player profile route.
- Any messaging module (direct, match, team).
- A separate XP system.
- Push integration.
- Home "Looking to Play" toggle and presence.
- A mismatch in bio length: mobile allows 500 characters, backend allows 280.

**What I could not see or verify:**
- Whether the repository state still matches the snapshot. It may have moved since 6 Dec.
- Whether the existing test suite passes. No baseline exists yet; T09 must create one.
- The real contents of `AGENTS.md` (branch rules, which win over the master prompt), the spec templates, and which task IDs T01–T08 cover.
- Whether Testcontainers/Docker, Android/iOS devices, an object-storage account, a person-segmentation provider or an Expo push account are available.
- The screenshots (Home, Matches, Search). They are only referenced in the spec, and the visual baseline is the repo plus those images.
- Whether a licensed or original set of sport photographs exists. Nothing in the spec says assets are supplied.

## 2. Goal and what "done" looks like

**Goal.** Extend the existing EKIPA app into a social network for athletes and teams. It should let a person find players, signal availability, join matches, message people, build friendships, and earn participation XP, all without rebuilding the app or changing its visuals, themes, typography, branding or five tabs.

**Done means, for the whole programme:**
1. `docs/specs/social-platform-upgrade/` exists with a feature spec, architecture gate and task breakdown. T09–T22 are added to the existing workflow without resetting earlier progress.
2. Every task T10–T22 meets its stated "acceptance evidence", with tests passing in the same run that marks the task complete. The root `npm test` plus focused tests pass. PostgreSQL/Testcontainers tests pass for migrations and concurrency.
3. API changes are in `openapi.yaml`. Every new string exists in sq, mk and en. Migrations are new Flyway versions after the actual latest one (not assumed to be V31), and no applied migration is edited.
4. Existing functionality is verified unchanged against the T09 baseline. That includes eligibility and one-team-per-activity rules, tournaments, blocking and account deletion.
5. Human gates stay open until a person verifies them. These are real-device push, real-device portraits, Android/iOS checks, legal review and store requirements. The final report says plainly what is unverified.
6. The Home, Matches and Search screens still look like EKIPA, with the sport photography as subtle texture only.

**Scope fence.** The spec's section 06 backlog items (feed, reliability score, achievements UI, recommendations, recurring matches and so on) are tracked, not built. Notification-type achievements in T20 depend on whether any achievements exist. See question 7.

## 3. Milestones, in order

The dependency edges below are my inference from the task text. The spec gives no explicit graph, and T09 must produce one.

Each entry gives: **Built / Check / Depends on / Decision needed first.**

### M0. T09: Repository audit, spec, baseline (P0)
- **Built:** The audit of all modules. `docs/specs/social-platform-upgrade/` with feature spec, architecture gate and task breakdown. T09–T22 registered in the existing workflow. A list of conflicts: validation rules (bio 280 vs 500), duplicated logic, incomplete routes, privacy leaks, time-zone inconsistencies, stale docs. A decision log for the five product decisions. A dependency graph. A documented test baseline with failures recorded.
- **Check:** The owner can read the spec and the dependency graph and approve them. The baseline report shows which of root `npm test`, the backend tests and the mobile tests pass or fail *before* any change. No application code is changed.
- **Depends on:** Repo access, a working local toolchain (Java 21, Node, Docker for Testcontainers).
- **Decision:** Owner approves the spec and decision log. The five product decisions are recorded here with their recommended defaults marked "not approved".

### M1. T10: Sport photography on match cards (P0, mobile)
- **Built:** A central sport-image registry (aliases, generic fallback, bundled optimized local assets). It is applied inside the shared `MatchRow` and the Home upcoming-match ticket. That covers Home, Matches, Search and detail surfaces. Images are at about 8–15% opacity with a dark gradient overlay.
- **Check:** Screens look the same except for the faint photo. Title, date, venue, sport tag, spots and badges keep their size and hit areas. The right image shows for each supported sport and unknown sports get the fallback. It is readable at large text sizes and on narrow screens, and scrolling a long list has no obvious jank. Accessibility tests pass. The owner can scroll Home/Matches/Search on a phone.
- **Depends on:** T09 only. It is independent of the other tasks and can run in parallel with M2.
- **Decision:** Who supplies or approves the photo assets and their licence. That is a person, not the agent (see question 3).

### M2. T11: Geographic catalog (P0)
- **Built:** `countries` / `cities` tables with stable IDs and localized names and aliases. Country-dependent city picker with search and a custom-locality fallback. Residence country stored separately from the optional display flag. Safe migration of existing Tirana / Prishtina / Skopje values, kept backwards compatible. Wiring into Home city selector (appearance unchanged), profile, match/team creation, venue discovery and search filters.
- **Check:** Migration test on PostgreSQL turns legacy city strings into IDs with no data loss. Owner can pick a country and city on a device, create a match there, and find it through search. Existing three-city users still see their city.
- **Depends on:** T09.
- **Decision:** Launch geography (decision 5). Until it is answered I build a worldwide-capable catalog but only seed and test North Macedonia, Albania and Kosovo.

### M3. T12: Expanded profiles and profile completion (P0)
- **Built:** Extended `ProfileResponse`, `ProfileUpdateRequest`, `PlayerProfileService` and the mobile editor. Fields cover username (where supported), country, city, flag, bio, languages, interests, per-activity skill/experience/position, training and playing frequency, play style, days and hours, and per-field privacy. Completion progress on the Profile tab with deterministic percentages, links to incomplete sections and incremental save. Bio limit reconciled across mobile, backend, OpenAPI and tests.
- **Check:** Round-trip tests for each field. A completion test that gives the same percentage for the same data. The same validation message on the client and the server. Privacy tests prove a hidden field is not returned to others. Registration and login still work.
- **Depends on:** T09, T11 (country/city fields).
- **Decision:** Which bio limit wins (question 5). Which fields are required vs optional.

### M4. T13: Portrait upload and background removal (P0, media)
- **Built:** Camera/gallery, preview, crop, replace, delete. A provider-independent storage interface and a background-removal interface, each with an explicit "unavailable" implementation. Async processing, with type/size/dimension checks and EXIF stripping. Normalized head-and-shoulders transparent WebP/PNG plus thumbnail. Processing, failed, retry and manual-crop states. Avatar/`PlayerRow` support with initials fallback and a borderless hero portrait. Account deletion removes media.
- **Check:** Unit and integration tests with fake providers (bad file types, oversize, EXIF stripped, failure falls back to the manual crop). Delete-account test removes assets. The owner can upload a photo on a real phone and see consistent scale. The real provider and real-device check are a **human gate**.
- **Depends on:** T09, T12 (profile fields and portrait reference). Hero display is refined in T14.
- **Decision:** Storage provider, segmentation provider and budget, retention policy (question 4).

### M5. T14: Public player profiles and social graph (P0)
- **Built:** A privacy-aware public profile response that excludes email, phone and date of birth. A typed `playerProfile` route opened from search, friends, rosters, team members and leaderboards. Contextual actions: Add Friend, Pending, Accept, Friends, Unfriend, Invite to Match, Message, Report, Block. Search by username, name, activity, country and city. All of it reuses `SocialGraphController/Service`, `PlayerSearchService` and `BlockService`.
- **Check:** Integration tests for the public / friends / private visibility matrix and blocked-user cases (a blocked profile looks non-existent). Owner flow: search a player, open the profile, send a friend request, accept from another account. The Message button is hidden or marked unavailable until T19.
- **Depends on:** T09, T11, T12; T13 for portraits (initials fallback works until then).
- **Decision:** Public visibility defaults and whether friend count is shown. Needs the owner (question 6).

### M6. T15: Live Looking to Play toggle (P0)
- **Built:** The Home toggle under the city header, before Your Next Match. OFF reads "Looking to Play"; ON reads "Ready to Play" with a breathing glow of about 2.4 s using `useOpacityLoop`, and a static state under reduced motion. It maps one quick session onto the existing per-activity availability posts with no second source of truth, and prevents duplicate sessions and repeat taps. Server-authoritative state with expiry, persistence and failure recovery. "Friends Ready to Play" on Home and a badge on profiles, friend lists and search, honouring privacy and blocks. Invite through the existing match-invitation flow.
- **Check:** Tests for toggle on/off, expiry, no duplicates under double-tap, and two devices agreeing. A friend sees the badge; a non-friend or blocked user does not. A reduced-motion test. Failed network call rolls the toggle back. The owner can try it on two phones.
- **Depends on:** T09; T14 for badges on public profiles and the invite action. The toggle itself could start after T09.
- **Decision:** Duration (decision 1). Until answered: options 1, 2, 4 and 8 hours behind a config default, with the default stated as unapproved.

### M7. T16: Professional account settings (P0)
- **Built:** `SettingsScreen` expanded into account info, password/security, active sessions (reusing session revocation), connected accounts (Steam/FACEIT), privacy, availability visibility, messaging, friend requests, notifications, blocked users, language, accessibility, help, terms/privacy, deletion and sign-out. Sensitive actions require confirmation or reauthentication. Every control persists, and unconfigured integrations are labelled unavailable.
- **Check:** Per-setting persistence and rollback-on-failure tests. Privacy settings change what other users see. Test that no control is shown as working when it is not. Owner can change each setting, restart the app and see it kept.
- **Depends on:** T09, T12, T14 (blocked users list); the messaging and notification controls cannot truly work until T18 and T20.
- **Decision:** Whether to ship T16 in two passes (see section 4 and question 8). Legal text and help content come from the owner.

### M8. T17: Participation XP and national leaderboards (P0)
- **Built:** `player_xp_events` as an append-only, auditable table with configurable rules, unique event keys, daily limits, duplicate detection and admin reversal. The XP is separate from Elo, and `RatingService`, `LeaderboardService`, seasons and competitor ratings stay untouched. Stronger casual attendance confirmation where today's is too weak. A leaderboard with global/country/city/friends scopes, sport and time filters, pagination, own position, podium, portraits and flags, plus an XP/Elo toggle. Guards on country changes.
- **Check:** Concurrency tests (parallel awards for the same event give one row). Unverified or cancelled matches earn 0. Reversal test. Stable ordering and ties. Scoped privacy. Owner flow: finish a verified match with two accounts and watch XP appear.
- **Depends on:** T09, T11 (country/city scope), T14 (profile navigation); T13 for portraits.
- **Decision:** Ranking model (decision 2) and **approval of XP values** (question 2). Spec says the values are proposed only.

### M9. T18: Messaging backend and real-time (P0)
- **Built:** A bounded messaging module: `conversations`, `conversation_members`, `messages`, `message_receipts`. DIRECT requires accepted friendship, MATCH requires organizer or confirmed participant, TEAM requires active membership. All permissions are derived from the existing match, team and friendship domains. REST for history, pagination, send, unread and receipts. Authenticated WebSocket for live events. Idempotent conversation provisioning and send retries, stable ordering, reconnect sync, rate limits, message reports, blocking, moderation and account-deletion behaviour.
- **Check:** An authorization matrix integration test. Proof that unauthorized users cannot subscribe, read or send, including after block, unfriend, leaving a match or losing team membership. Retry and reconnect tests. All run on PostgreSQL.
- **Depends on:** T09, T14 (friendship and block behaviour), T16 (messaging privacy setting), existing match and team modules.
- **Decision:** Retention policy for departed members and deleted accounts, and attachment rules (question 4).

### M10. T19: Mobile messaging experience (P0)
- **Built:** Inbox from the Home header and Profile, with All/Friends/Matches/Teams filters, previews, timestamps, unread dots and portraits. A shared conversation screen with text, retry, replies, typing, read receipts, mute, report, pinned announcements and approved image attachments. Entry points from profiles, friends, match detail and team detail. Offline, reconnect and session-expiry handling.
- **Check:** End-to-end direct, match and team chats between two accounts. Unread counts sync across devices. Reconnect after airplane mode. Restricted conversations are not reachable. Report works.
- **Depends on:** T18, T13 (image handling pipeline for attachments), T14.
- **Decision:** Attachment scope and pinned-announcement rules (the spec says "as specified" but does not specify them).

### M11. T20: Notifications and push (P0)
- **Built:** `notifications` and `device_tokens`; an in-app notification centre with unread, mark-read, pagination and typed deep links. Expo-compatible push abstraction with an unavailable implementation, token registration and revocation, category preferences, quiet hours, retries, deduplication, hidden previews where configured. Events: friend requests, match invites and reminders, team invites, unread messages, availability invitations, tournament updates, achievements.
- **Check:** Persistence, preference, quiet-hours and dedup tests, and deep-link tests. Presence and animation refreshes never trigger a push. **Real push delivery cannot be proven by mock tests**; it needs a real device and credentials, and stays an open human gate.
- **Depends on:** T18 and T19 (message events), T15 (availability invites), T16 (preferences).
- **Decision:** Expo/FCM/APNs credentials and who owns them (question 4).

### M12. T21: Team creation and social experience (P1)
- **Built:** A four-step wizard over the existing `OfficialTeamService`: sport and eligibility, identity (crest, abbreviation, description, country, city), roster and recruitment (invite friends, positions, skill, policy), review and publish with a preview. Team profile gains roster portraits, roles, rating, match history, achievements, recruitment and Team Chat.
- **Check:** Wizard validation tests. Existing eligibility, licence, one-team-per-activity and concurrent membership tests still pass. Tournament and team-match regression tests. Team chat opens and only active members can read it.
- **Depends on:** T11, T13 (crest/portraits), T14, T18/T19 (chat). The wizard could start after T11 and T14, with chat and achievements added later.
- **Decision:** Crest upload limits. The "achievements" section shows nothing real unless the owner confirms an achievements scope (question 7).

### M13. T22: Final quality, security and release gate (P0)
- **Built:** The full integration flow run from registration through account deletion. Audits of API and WebSocket authorization, uploads, privacy, abuse, geography consistency, time zones, localization, accessibility, memory and scroll performance. Device matrix. Review of every migration on PostgreSQL. Updated status, specs, contracts and runbooks. A release checklist.
- **Check:** Complete test evidence, the device results, and a list of remaining blockers. Not complete until the human gates are closed or explicitly listed as open.
- **Depends on:** Everything above.
- **Decision:** The owner accepts the remaining risks and signs off the release.

## 4. What can start now, and what is blocked

**Can start now (needs only repo access and a local toolchain):**
- **T09.** It is the first step, and nothing else should change application code before the baseline exists.
- **After T09:** T10 and T11 can run in parallel. T10 only blocks on assets. If no licensed photos are supplied, I can build the registry, fallback and overlay with placeholder or original generated assets, and mark the real assets as pending.
- **T15's toggle** can be built once T09 is done. Badges on profiles wait for T14.

**Blocked, and what unblocks it:**
- **Everything in T10–T22:** blocked on T09 approval and a working baseline. Unblock: owner approves the spec and decision log.
- **T13 real processing:** blocked on a chosen storage and segmentation provider with credentials and a budget. Until then only the interfaces and the "unavailable" implementations can be built and tested with fakes.
- **T13 and T20 real-device checks:** need a physical Android/iOS device and a person to run it. Mock tests do not close these gates.
- **T20 push delivery:** needs Expo project and FCM/APNs credentials.
- **T17 awards:** XP values are proposals only. I can build the configurable rules engine, but values stay unapproved defaults until the owner confirms.
- **T16 messaging and notification toggles:** cannot truly work until T18 and T20. Unblock: either split T16 into two passes (the rest now; messaging and notification controls after T20) or show those items as "unavailable" until then. The spec forbids fake controls.
- **T19:** blocked on T18.
- **T21 team chat:** blocked on T18/T19.
- **T22 "done":** blocked on all human gates, legal review and store requirements.
- **Anything needing Docker/Testcontainers or PostgreSQL:** blocked if the local environment cannot run them. T09 must find that out first.

## 5. Risks and unknowns

1. **The spec is not evidence.** The audit was read from source, not run, and no tests were run. Claims such as "Implemented" may be wrong. T09 re-verifies, and I will not trust the table in section 1.
2. **Snapshot drift.** The tree is pinned to `459f247e…` from 6 Dec. The next migration number, existing endpoints and task IDs T01–T08 may differ. Mitigation: re-check the version at the start of every migration.
3. **Spec conflicts to resolve in T09.** Bio 500 vs 280. T21 is P1 but T22 requires team chat. The roadmap gives T09–T11 as one to two weeks, which is optimistic given the baseline work. T20 lists "achievements" notifications while achievements are a backlog item.
4. **Scale and length.** The whole programme is 10–16 weeks of work by the spec's own estimate. I should not mark anything complete without evidence, so schedule risk is high.
5. **Privacy and safety.** Public profiles, the flag-versus-residence distinction, messaging, portraits and notification previews are all leak risks. Blocks, unfriending and leaving a match or team must revoke message access at once. Age data should never leak. Portraits must avoid any biometric or facial-recognition use.
6. **Concurrency.** XP double-award, duplicate availability sessions, duplicate conversations and the one-team-per-activity rule all need unique constraints and transactions, tested on real PostgreSQL.
7. **Migration risk.** Legacy city strings to stable IDs is a data migration with no rollback once applied. It needs a test on a copy of realistic data. Applied migrations must never be edited.
8. **Time zones.** The spec expects inconsistencies. This matters for XP weekly windows, availability expiry and match reminders. Choose one rule (store UTC, convert for display, and define "week" per country or per user) in T09.
9. **Visual regression.** Photo backgrounds and new screens could shift layout or hurt readability. Compare against the owner screenshots, and test large text and narrow screens.
10. **Cost and legal.** Segmentation, storage, push and image licences cost money and need legal terms (retention, deletion, privacy policy text, store review). I cannot decide these.
11. **Real-time infrastructure.** A single-node WebSocket is fine for a modular monolith, but multi-instance delivery would need Redis. The spec says to add it only if measured.
12. **Abuse.** Messaging and image attachments add moderation load. Spam, harassment and NSFW images need rate limits, reports and admin tooling (Next.js admin may need new screens, which the spec does not list).
13. **Not verifiable by me:** performance on real devices, push delivery, and the look and feel on iOS.

## 6. Questions for the owner

1. **Looking to Play duration.** Manual OFF only, automatic 2 hours, or a choice of 1/2/4/8 hours? *Assumption:* the choice of 1/2/4/8 hours, with 2 hours as the default, built behind configuration and marked unapproved.
2. **Ranking and XP.** Do you approve keeping XP and Elo separate, and the proposed XP values (+20 match, +10 organize, +30 competitive, +50 tournament, +15 three days a week)? *Assumption:* separate XP and Elo, and values are configurable defaults, not final.
3. **Match photos.** Who supplies the sport photographs, or may I use originals/generated ones? Which sports must be covered? *Assumption:* I build the registry and fallback with placeholder assets, and you supply or approve licensed images before release.
4. **Providers and credentials.** Which services do you want for object storage, background removal and push (Expo, FCM, APNs)? What is the budget, and what are your retention rules for photos and chat after leaving a group or deleting an account? *Assumption:* provider-agnostic interfaces with "unavailable" implementations, no real provider wired in, and retention is a documented placeholder pending your decision.
5. **Bio length.** Is the limit 280 (backend) or 500 (mobile)? *Assumption:* 280, as the backend is the source of truth, unless you say otherwise. Existing longer bios are kept and not truncated.
6. **Profile photo and visibility defaults.** Is the profile photo optional (the spec's recommendation), and should new profiles be public, friends-only or private by default? Is accepted friend count shown on public profiles? *Assumption:* photo optional and encouraged through completion; the default stays whatever the repo uses today; friend count is shown only where visibility permits.
7. **Feed and achievements scope.** Do you want the sports activity feed (decision 3) and an achievements system now, or only profiles, friends and messages? *Assumption:* neither is built. Both go on the backlog, and the T20 and T21 "achievements" items show nothing until you confirm.
8. **Launch geography and release order.** Is North Macedonia, Albania and Kosovo the first launch, with a worldwide catalog behind it? May T16 ship in two passes, with messaging and notification controls after T18/T20? *Assumption:* yes to both. The catalog is worldwide-capable, and tests and seed data focus on those three countries.
