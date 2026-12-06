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

## Closed after the first release pass
- Team rosters open each member's public profile.
- "Invite to match" on a friend's profile lists the upcoming matches you organise and sends the invitation (the server still decides: owner only, friends only, not started).
- A single chat message can be reported (target type `MESSAGE`, only by someone who could read it); the moderator sees a copy of the text.
- The details editor covers interests, training frequency and level, experience and positions per sport; the public profile shows them under the existing privacy rules.
- Portraits: pick from the photo library, upload, change and remove on the phone; other players see them through `GET /v1/players/{id}/portrait` under the public profile rules. Stored pictures are scaled to 512 px.
- Match creation offers "Other city" from the geographic catalog next to the three pilot cities.

## Known gaps (not hidden)

- Photo posts: no scheduled cleanup; expired posts are removed when anyone loads the story row. No camera capture (library only). No replies or reactions to a post. Two-device check of posts and the Chats tab is a HUMAN step.
- Home, the Matches tab, search filters and venues still filter by the three pilot cities; matches in other catalog cities appear under "All cities" in Search, in "My matches" and through invitations.
- Portraits show on your own profile and on player profiles, not yet in every list row (rows would fetch one picture each; a batched or URL-based delivery should come with the real object store).
- Phone push-token registration is not built (needs `expo-notifications` and a push provider).
- Settings has no help or legal pages (no approved text) and no connected-sessions list; those controls are left out rather than faked.
