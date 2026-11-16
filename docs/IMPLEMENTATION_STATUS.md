# EKIPA implementation status

This checklist is the persistent progress record for the product specification in `EKIPA_Specifikimi_i_Plote_i_Produktit_dhe_Implementimit.docx`. A checked item means implemented and verified, not merely designed. External credentials, legal approvals, and partner access remain explicit gates.

## Current checkpoint

**Stage A — Foundation: in progress.** The activity catalog and a development-only account/profile vertical are implemented. Stage B now includes a first unified discovery search slice:

- Implemented: monorepo baseline; Spring Boot REST API; PostgreSQL/Flyway catalog, identity, profile, activity-selection, session, and password-reset schemas; localized catalog endpoints; email registration/verification and mock-backed password reset in development; login, opaque access/refresh tokens, refresh rotation, logout and session revocation; private profile editing and multi-activity selection; Expo catalog/auth/profile screens; secure OS token storage; sq/mk/en interface copy; OpenAPI contract; local database compose file; and CI jobs.
- Validation: API `mvn verify` passes (39 integration tests, including concurrent capacity, reciprocal-block/profile privacy, match discovery, and waitlist-offer acceptance/decline/expiry); mobile TypeScript check and Android JavaScript bundle export pass; OpenAPI YAML parses and Flyway migrations run through version 10 in the test database.
- Not implemented yet: real email delivery, phone OTP, unified discovery for teams/venues, activity-specific positions/levels/ratings, match/team/tournament invitations, full match lifecycle/result/dispute handling, admin app, and deployment.
- Stage B in progress: unified authenticated `GET /v1/search` returns localized activities, verified player profiles, active individual availability posts, and upcoming casual matches with type/activity/city/mode filters where applicable, relevance ordering, and a 20-result cap. Match search includes schedule/capacity data, respects organizer profile visibility and reciprocal blocks, and the mobile search result can open the casual-match screen pre-filtered by its title. City filtering is case-insensitive and uses only profile city (no precise location), availability search excludes posts whose specified time window has elapsed, and platform text can find availability posts while results expose their time/platform metadata. The mode filter distinguishes `PLAYER_LFG` from `INDIVIDUAL_LTP`. Authenticated `GET /v1/availability/matches` recommends active, same-activity posts with complementary modes; it enforces post visibility, expiry, and reciprocal blocks, returns distinct candidates, and ranks same-city public profiles first. Optional active availability windows must overlap when both posts specify them, and specified platforms must match case-insensitively; unspecified constraints are treated as unknown, not as incompatibility. Mobile offers availability starts now, in one hour, or in 24 hours, with a two-hour window displayed in Europe/Skopje time. Platform/server is descriptive metadata only, not a live matchmaking integration. An expiry worker marks due availability posts and cancels pending invitations at a one-minute cadence, in addition to the list endpoint's immediate expiry sweep. Recommendations do not reserve match places; owners can invite suggested friends through the existing explicit-consent workflow. Skill/rank compatibility and team matching remain open. Player search respects profile visibility and reciprocal blocks; availability visibility and blocks are enforced, and city is returned for availability only when the owner's profile is public. Tests cover compatibility, city/mode filtering, public profile city privacy, friend visibility, expiry, reciprocal blocks, time overlap and expiry, platform compatibility, unspecified constraints, and match visibility/capacity/search metadata. The mobile profile can request and review recommendations for an active availability post, then invite a suggested friend. Unified search UI exposes city/activity/type/mode filters and supports friend requests from player results and opening a searched match. Friend requests (pending/accepted/declined/cancelled), symmetric friendships, unfriend, and block/unblock are implemented in the API and mobile profile; users can review incoming/outgoing requests, accept/decline/cancel, remove friends, and confirm block/unblock actions. Database-backed per-user limits cap player and unified search at 30 requests/minute, availability matching at 30/minute, friend requests at 10/hour, and availability invitations at 10/hour, returning HTTP 429 when exceeded. Individual `PLAYER_LFG`/`INDIVIDUAL_LTP` availability posts can be created, listed, privacy-filtered, updated/closed, and expired; owners can invite verified friends, whose accept/decline/cancel workflow is connected to the mobile profile. Blocking prevents invitations and hides invitation records; accepting records consent to coordinate only and does not reserve match capacity or create membership. Team availability modes, match/team/tournament invitations, richer skill/rank compatibility, and unified search for teams or venues remain open.
- Integrations requiring credentials or legal approval are not represented as working integrations.
- Environment limitation: Docker is not installed here, so the PostgreSQL compose service was not started; API integration tests use H2 in PostgreSQL compatibility mode. Android bundle export is not a signed store build.
- Dependency note: `npm audit --omit=dev` reports three moderate transitive `minimatch` advisories under Expo tooling; the available automatic fix requires a breaking Expo downgrade, so it was not applied.
- Email verification uses a one-time development mock code visible only in the `dev`/`test` profiles. The default profile is `prod`, where database connection settings are required and registration fails closed with HTTP 503 until a real email provider is configured.

## Roadmap

| Stage | Required delivery | Status / exit gate |
|---|---|---|
| A — Foundation | Monorepo, CI, auth, activity catalog, profile, translations, DB migrations, design system | In progress. Exit only when mobile login and profile work and the test pipeline is green. |
| B — Social/Discovery | Friends, search, Looking to Play, invitations, moderation basics | In progress. Player and availability invitations work end to end; unified discovery now includes casual matches but still omits teams and venues, and other invitation types remain open. |
| C — Matches & Teams | Match lifecycle, atomic join/waitlist, official-team exclusivity, casual squads | In progress. A public casual individual-slot API plus mobile create/browse/join/waitlist/leave/cancel screen is verified; leaving promotes the first eligible waiter with a ten-minute reserved-place offer that can be accepted or declined, and expires to the next waiter. Match starts are offered in one hour or 24 hours with a 90-minute duration. Full lifecycle, teams, and team-vs-team rules remain open. Exit: concurrency tests prove capacity and one official team per activity. |
| D — Competition | Rankings, seasons, verified results, tournaments, brackets, referees | Not started. Exit: ranked results require approved fixtures and deterministic bracket tests pass. |
| E — Esports & Identity | Steam/FACEIT adapters, external stats distinction, identity-provider interface | Not started. External APIs remain disabled/mocked until authorized; identity biometrics remain disabled in production pending legal approval. |
| F — Admin & Launch | Admin moderation, observability, security, deployment, stores and handover | Not started. Exit: pilot acceptance tests, runbooks, and mobile builds are verified. |

## Acceptance criteria

`[x]` means implemented and verified; `[ ]` means still open.

- [ ] **AC-01** Multi-activity profile retains separate activity ranks.
- [ ] **AC-02** Reject a second active official team in the same activity with HTTP 409.
- [ ] **AC-03** Allow a user to join an official team in a different activity.
- [ ] **AC-04** Reject official-team creation below Gold I without a license.
- [ ] **AC-05** Create an eligible captain's pending team and membership atomically.
- [ ] **AC-06** Allow casual squads independently of official-team membership.
- [x] **AC-07** Concurrent match joins cannot exceed capacity. Integration coverage currently runs against H2 in PostgreSQL compatibility mode; validate against PostgreSQL before production.
- [x] **AC-08** Leaving a match offers a time-limited place to the first eligible waitlisted player. Offers reserve capacity for ten minutes; acceptance joins the player, while decline/expiry advances FIFO to the next eligible waiter.
- [ ] **AC-09** Search returns relevant activity, match, team, and player results without exposing private data. Unified search now returns activities, players, individual availability posts, and casual matches; team/venue search remains open.
- [x] **AC-10** Accepting a friend request creates one symmetric friendship.
- [ ] **AC-11** Blocks prevent prohibited search, invitation, chat, and private-data access. Player search, friendship requests, availability invitations, and availability visibility are covered; match/team/tournament invitations and chat are not implemented.
- [x] **AC-12** Expired Looking-to-Play posts are excluded from recommendations. The feed omits expired candidates and marks an owner's expired posts; integration tests verify expired candidates are excluded.
- [ ] **AC-13** Casual match results do not change ranked ratings.
- [ ] **AC-14** A verified ranked result changes ratings at most once.
- [ ] **AC-15** Disputed ranked results do not publish unapproved rating changes.
- [ ] **AC-16** Group-plus-knockout tournament fixtures and standings are deterministic.
- [ ] **AC-17** A referee not assigned to a fixture receives HTTP 403 on score submission.
- [ ] **AC-18** A no-show report without match participation is rejected.
- [ ] **AC-19** Reports require review and allow response/appeal; one report causes no automatic ban.
- [x] **AC-20** Profile editing rejects changes to protected rank and verification data.
- [ ] **AC-21** Steam linking uses official OpenID and never requests a Steam password.
- [ ] **AC-22** Unavailable FACEIT data is shown as unavailable/stale, never invented.
- [ ] **AC-23** Identity verification stays disabled in production without legal/provider approval.
- [ ] **AC-24** Navigation, errors, and notifications localize in Albanian, Macedonian, and English.
- [ ] **AC-25** Account deletion follows the documented privacy workflow and retention policy.

## Blockers and production gates

- No email/SMS, Steam, FACEIT, identity-verification, push, maps, or payment credentials are configured. Implement adapters and safe unavailable/mock states before attempting live connections.
- Identity biometrics require North Macedonia/GDPR applicability review, legal basis, DPIA where required, vendor DPA, transfer/retention review, and explicit production approval.
- Production payments require a licensed provider and regional legal/merchant setup; the initial product records offline/pay-at-venue only.
- App Store / Play Store signing accounts and deployment credentials have not been provided.

## Daily continuation

Continue Stage B discovery and invitation coverage (including unified team/venue search, match/team/tournament invitations, and richer compatibility matching using time/platform/skill constraints), then extend the Stage C match API and mobile experience while tracking Stage A external integration gates. Update this document only after verifying corresponding code/tests, and create/push a small commit to `main` only after a stable checkpoint is tested. Never mark later stages or acceptance criteria complete based only on scaffolding.
