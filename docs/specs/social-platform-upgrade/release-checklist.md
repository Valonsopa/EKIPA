# Release checklist: social and competitive upgrade (T22)

Honest state at the time of writing. "Done" means a test passed in the same run that ticks the gate; "Open" needs a person, a provider or an owner decision.

## Done (automatic evidence)
- Root `npm test`: type check, mobile Jest, admin Jest, Android export, `mvn verify` with Docker running (PostgreSQL tests executed).
- Contract: `packages/contracts/openapi.yaml` parses and lists every endpoint added in T11 to T21.
- Strings exist in sq, mk and en for every new screen.
- Authorization rules are tested: messaging (derived from friendship, match or team membership; unknown and unauthorized both answer 404), public profile visibility, blocks, leaderboard privacy, portrait routes (own file only, 401 without a token).
- Concurrency rules proven on PostgreSQL: XP awarding, messaging conversation creation, plus the earlier T-series suites.
- Account deletion removes the new personal data (see `docs/runbooks/upgrade-config.md`).

## Open: needs a person
- Two-device check of messaging, Ready to Play and notifications (HUMAN gates in T15, T19, T20).
- Real-device check of animations, the team wizard, settings and portrait upload.
- Walk the Android and iOS builds through `docs/runbooks/app-store-submission.md`.

## Open: needs a provider or credentials
- Object storage for portraits, background removal, push provider (D10). Until configured: upload answers 503, pictures show initials, no push is sent.
- Phone push-token registration needs the push provider and `expo-notifications`.

## Open: owner decisions (docs/specs/social-platform-upgrade/decisions.md)
All of D1 to D12 are still marked not approved; the defaults used are named in each task report.

## Known gaps (not hidden)
- The geographic catalog is used by profile and the team wizard; Home, match creation, search filters and venues still use the pilot city list.
- Interests and per-sport preferences have API support, but the phone has no editor for every field.
- Public profile shows from search, friends, leaderboard and match participants; team rosters link is not added. "Invite to match" is not on the profile.
- Portraits can be uploaded and read by the owner only; other players do not see them yet (no public portrait route, no Avatar wiring).
- Settings has no help or legal pages (no approved text) and no connected-sessions list; those controls are left out rather than faked.
- Messages have no message-specific report type.
