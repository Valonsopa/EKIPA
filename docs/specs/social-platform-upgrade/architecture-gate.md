# Architecture gate: Social and Competitive Platform upgrade

- **Feature ID:** `social-platform-upgrade`
- **Status:** `pending` (proposed by the agent, not approved by the owner)
- **Relevant ADR:** `docs/adr/0001-modular-monolith.md`, `docs/adr/0002-elo-ratings-and-seasons.md`

## Decision

Keep the Spring Boot modular monolith. Extend `profile`, `availability`, `rating`, `team` and `account`; add three new bounded packages, `messaging`, `notification` and `media`, plus an XP area next to `rating` (separate tables, no change to Elo code). The phone app and admin site keep their structure; new code goes into feature folders under `apps/mobile/src`.

## Context

- Pilot scale (hundreds to low thousands of players). One API instance today (`infra/docker-compose.prod.yml`).
- Strong rules already exist and must not move: blocking is one shared SQL macro (`BlockService`, `NOT_BLOCKED(a, b)`), rate limits are in `ratelimit`, deletion is in `AccountDeletionService`.
- Docker is not available in this environment, so PostgreSQL-only proofs run elsewhere (CI or the owner's machine).

## Options considered

| Option | Benefit | Cost / risk |
|---|---|---|
| A. Extend the monolith with bounded packages (chosen) | Reuses auth, blocks, rate limits, deletion and tests; one deploy | Packages must stay disciplined to remain extractable |
| B. Separate chat service | Independent scaling | New deploy, auth and data duplication; not needed at pilot scale |
| C. Third-party chat SaaS | Fast | Data leaves the platform, blocks and membership duplicated, cost, privacy review |
| D. Redis for real-time fan-out now | Multi-instance delivery | Extra infrastructure before any measured need |

## Selected design

- **Domain boundaries.**
  - `profile`: country, flag, portrait reference, languages, interests, per-activity preferences, per-field privacy.
  - `catalog`: gains `countries` and `cities` (stable ids, localized names, aliases).
  - `availability`: remains the single source for Ready to Play; the Home toggle is a quick session over it.
  - `xp` (new, beside `rating`): `player_xp_events`, rules, reversal; reads verified check-in and results, never writes ratings.
  - `messaging` (new): conversations, members, messages, receipts. Membership is **derived** from friendship, match and team tables at request time, never from client claims.
  - `notification` (new): in-app notifications and device tokens; a `PushSender` interface with an "unavailable" implementation.
  - `media` (new): `MediaStorage` and `BackgroundRemover` interfaces, each with an "unavailable" implementation, plus asset metadata.
- **API boundary.** Contract first in `packages/contracts/openapi.yaml`. Extend responses with new optional fields; new resources under `/v1`. WebSocket handshake authenticates with the same access token; each subscription is re-authorized.
- **Database invariants.** New migrations from V31. Unique constraints: one XP event per `(player, event_key)`; one open availability session per player; one DIRECT conversation per ordered friend pair; one conversation per match and per team; one membership row per `(conversation, user)`; message idempotency key per `(conversation, sender, client_id)`. Text columns have lengths that match validation (see conflict C1 in the audit).
- **Transaction boundary.** XP award, conversation provisioning, message send with receipt, availability toggle and any roster or membership change run in explicit transactions; rows that race are locked, as `MatchService` already does.
- **Time rule (proposed D7).** Store UTC instants. Format in the city's zone. Define day and week for XP in the player's country zone. The three plain `TIMESTAMP` columns in V20 are noted for any future time logic.
- **Mobile changes.** New routes `playerProfile`, `inbox`, `conversation`, `notifications`, `completeProfile`, `leaderboard`; new shared pieces reuse `theme/tokens.ts`, `theme/ui/*`, `useReducedMotion` and `useOpacityLoop`. The Search bar and filter sheet from the launch polish are the model for filter UI.
- **External dependencies.** Storage, segmentation, push: configuration-backed, off by default, documented in `docs/` per environment variable.
- **Admin.** XP reversal and message-report review need admin screens and endpoints; the plan does not list them, so T17 and T18 must add them or T22 records them as open.

## Consequences

- **Required migrations (indicative, reconcile at each task):** V31 countries and cities and city ids; profile fields and per-activity preferences; media assets; XP events; messaging tables; notifications and device tokens; settings. Not all in one file; each task adds its own.
- **Required contract changes:** every task from T11 on edits `openapi.yaml`.
- **Required tests:** unit and integration tests per task; PostgreSQL (Testcontainers) for migrations and every concurrency rule; Jest for phone screens; accessibility checks on UI tasks; the full root `npm test` before any task is closed.
- **Account deletion:** each new personal-data table is registered in `AccountDeletionService` and its test in the same task that adds the table.
- **Future extraction risk:** messaging is the first candidate to extract; keeping its tables and permission checks behind one service interface keeps that cheap. Add Redis only if measured multi-instance delivery needs it.

## Open decisions

D1 to D12 in [decisions.md](decisions.md); none approved.
