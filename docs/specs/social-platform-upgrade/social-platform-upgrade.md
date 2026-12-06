# Social and Competitive Platform upgrade

- **Feature ID:** `social-platform-upgrade`
- **Status:** `proposed` (not approved by the owner, not implemented)
- **Roadmap:** extends the finished pilot (T00 to T08). Tasks T09 to T22 in `tasks/`.
- **Owners:** TBD
- **Source:** `EKIPA_Social_Competitive_Upgrade_Plan.docx` (prepared 2026-12-06, tree `459f247e…`); findings in [audit.md](audit.md); open choices in [decisions.md](decisions.md); test state in [baseline.md](baseline.md).

## Summary

Grow EKIPA from a discovery app into a social network for athletes and teams: find people, say "I'm ready to play", join matches, message, make friends and earn participation XP. **The visual identity stays as it is**: dark background, green gradients, sport colours, typography, branding and the five tabs. Every task extends an existing module; none rebuilds one.

Loop the product is built around: open EKIPA, Ready to Play, join a match, play and earn XP, make friends, chat and invite, repeat.

## Actors

- **Player:** signs in, edits a profile, searches, befriends, toggles availability, plays, chats, earns XP.
- **Captain / team owner:** creates and runs official teams, keeps eligibility and licence rules.
- **Moderator / super admin:** reviews reports and reverses XP (admin site).
- **System:** XP awards, expiry of availability, notification delivery.
- **External:** object storage, person segmentation, push (Expo, FCM, APNs). All behind interfaces with an "unavailable" implementation.

## Current implementation (verified in [audit.md](audit.md))

Present: auth, friends and blocks, reports, player search with visibility rules, per-activity availability API, activity ranks, Elo leaderboard API (per sport, no scope), official teams, team matches, tournaments, session revocation, account deletion, shared `MatchRow` / `PlayerRow` / `Avatar`, motion helpers.
Absent: country and city catalog, portraits and media, public player profile, messaging, XP, notifications and push, Home availability toggle, sport photography on cards.

## Requirements

Requirements are the plan's section 03 to 05, restated as testable statements. Each is owned by one task.

### Functional requirements

1. **T10 Sport photography.** Every `MatchRow` and the Home next-match ticket shows a sport photograph at about 8 to 15 percent opacity under a dark gradient, from one registry with aliases and a generic fallback, using bundled optimised assets. Size, layout, text, badges and hit areas are unchanged.
2. **T11 Geographic catalog.** Countries and cities with stable ids, localized searchable names and a custom-locality fallback. Residence country is separate from the optional display flag. Legacy Tirana, Prishtina and Skopje values migrate without loss. Home, profile, match and team creation, venues and search all use it.
3. **T12 Profiles.** Add country, flag, languages, interests, per-activity skill, experience and positions, training and playing frequency, play style, preferred days and hours, and per-field privacy. A profile-completion screen shows a deterministic percentage and links to incomplete sections, saving as you go. One bio limit everywhere (decision D6).
4. **T13 Portraits.** Camera or gallery, preview, crop, upload, async background removal, consistent head-and-shoulders framing, transparent optimised image and thumbnail, retry, manual crop, replace and delete. Real type, size and dimension checks; EXIF removed. No facial recognition. Account deletion removes the media.
5. **T14 Public profiles.** A privacy-aware player profile reached from search, friends, rosters, team members and leaderboards, with Add Friend, Pending, Accept, Friends, Unfriend, Invite to Match, Message, Report and Block. Never shows email, phone, date of birth or private fields; a blocked profile looks absent.
6. **T15 Looking to Play toggle.** A Home toggle under the city header. OFF "Looking to Play", ON "Ready to Play" with a slow breathing glow (about 2.4 s), static under Reduce Motion. State is held by the server, expires, cannot be duplicated, and is shown to permitted friends. One source of truth: the existing availability posts.
7. **T16 Settings.** Account, security, active sessions, connected accounts, privacy, availability visibility, messaging, friend requests, notifications, blocked users, language, accessibility, help, legal, deletion and sign-out. Every control saves and rolls back on failure; nothing that does not work is shown as working.
8. **T17 XP and leaderboards.** Append-only, auditable participation XP, separate from Elo. Verified attendance only, unique event keys, daily limits, admin reversal. Leaderboards by global, country, city and friends, per sport, by time window, with own position, a podium, and an XP or Elo switch.
9. **T18 Messaging backend.** Direct (accepted friends), match (organizer and confirmed participants) and team (active members) conversations. REST history and send, authenticated WebSocket, receipts, unread counts, idempotent sends, rate limits, reports and blocks. Permissions come from the existing match, team and friendship rules, re-checked on every read, send and subscribe.
10. **T19 Messaging on the phone.** Inbox from the Home header and Profile, filters All, Friends, Matches, Teams, shared conversation screen, retries, replies, typing, read receipts, mute, report, approved attachments, offline and reconnect handling.
11. **T20 Notifications.** A persisted notification centre with typed deep links, and a push abstraction with token registration, category preferences, quiet hours, retries and de-duplication. Presence changes and animations never push.
12. **T21 Teams.** A four-step create wizard (sport and eligibility, identity, roster and recruitment, review) and richer team profiles, without changing eligibility, licences, one-team-per-activity or tournament rules.
13. **T22 Release gate.** Full integration flows, authorization and upload audits, migration review on PostgreSQL, device checks, release checklist and an honest list of what is still open.

### Non-functional requirements

1. **Privacy:** email, phone, date of birth and private fields never leave the server for another user. Blocks hide users everywhere, including messages. Every new table with personal data is added to account deletion and its test.
2. **Security:** every endpoint and WebSocket subscription authorizes the caller server-side; rate limits on writes; no secrets in code; uploads validated by content, not file name.
3. **Consistency:** new rules live in services and run in explicit transactions. Uniqueness constraints back every "only once" rule (XP events, availability sessions, direct conversations, team membership).
4. **Localization:** every new string exists in Albanian, Macedonian and English.
5. **Observability:** new modules log with the existing request id and expose health through the existing actuator setup.
6. **Compatibility:** endpoints are extended, not replaced; `openapi.yaml` changes in the same task; migrations are new versions only (next is V31); applied migrations are never edited.
7. **Accessibility:** large text, narrow screens, Reduce Motion and screen-reader labels checked per UI task.

### Non-goals

Redesign or rebrand. A free-form social feed, stories, reels, video (backlog). Reliability score, achievements UI, recommendations, recurring matches, favorite venues, profile QR sharing, venue partnerships, clubs (backlog, tracked in the plan's section 06). Precise location collection. Identity or biometric checks.

## Acceptance criteria

IDs are local to this feature so they cannot clash with the product-wide `AC-nn` list.

| ID | Scenario | Expected result | Evidence required |
|---|---|---|---|
| SP-01 | Spec reviewed | Spec, gate, decisions and graph approved by the owner | Owner approval recorded in `decisions.md` |
| SP-02 | Baseline | Pass or fail per suite recorded before any application change | [baseline.md](baseline.md) |
| SP-03 | Sport photos | Correct image per sport, fallback for unknown, layout unchanged | Jest and accessibility tests; owner screenshots |
| SP-04 | Geography | Legacy cities migrate; new country and city work end to end | PostgreSQL migration test; device check |
| SP-05 | Profile | Every field round-trips; completion percent is deterministic; one bio limit | Backend and Jest tests |
| SP-06 | Portrait | Safe upload, consistent scale, failure fallback, deletion with account | Fake-provider tests; real-device gate (HUMAN) |
| SP-07 | Public profile | Search to profile to friend flow; private and blocked cases hidden | Integration test of the visibility matrix |
| SP-08 | Ready to Play | ON/OFF held by the server, expiry, no duplicates, friends see it | Backend tests, two-device check |
| SP-09 | Settings | Each setting persists and rolls back; no fake controls | Jest and backend tests |
| SP-10 | XP | Verified matches only; parallel awards produce one row; reversal works | Concurrency test on PostgreSQL |
| SP-11 | Leaderboard | Scopes, filters, stable order, own position | Backend and Jest tests |
| SP-12 | Messaging | Authorization matrix incl. after block, unfriend, leave, removal | PostgreSQL integration tests |
| SP-13 | Chat UX | Direct, match and team chat end to end; unread sync; reconnect | Jest plus two-device check (HUMAN) |
| SP-14 | Notifications | Persisted, preferences and quiet hours honoured, deep links work | Backend and Jest tests; real push (HUMAN) |
| SP-15 | Teams | Wizard validated; existing eligibility and tournament tests pass | Regression suite |
| SP-16 | Release | Full flow, audits, device matrix, remaining blockers listed | T22 report |

## Architecture gate

See [architecture-gate.md](architecture-gate.md).

## Open decisions

D1 to D12 in [decisions.md](decisions.md). None is approved.

## Human gates

Real-device portrait check, real push delivery, Android and iOS passes, legal and store review, owner approval of this spec. The agent never ticks a gate marked HUMAN.
