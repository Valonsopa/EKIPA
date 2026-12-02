tasks/T02.md
T02 — Discovery and social: venues, team availability, blocking everywhere
RECOMMENDED_AI: copilot auto

# T02 - Discovery and social: venues, team availability, blocking everywhere

Status: Not started | Completion: 0% (0/4 gates)

Recommended AI: copilot auto

- [ ] AUTO: Server integration tests cover venue search (by activity, city and name, with paging) and team availability (create, update, list, expiry); `npm test` passes
- [ ] AUTO: Server integration tests prove that a blocked user is hidden from, and cannot interact with, the blocker in search, posts, invitations, matches, squads and teams, in both directions (AC-09, AC-11); `npm test` passes
- [ ] AUTO: Mobile Jest tests cover the venue search and team availability screens (rendering results and the empty state, with the API mocked); `npm test` passes
- [ ] HUMAN: In the app, search for a venue and for a team that marked itself available, then block a test user and confirm they no longer appear anywhere

## Objective
Finish the discovery and social parts of the specification. Players can search venues and see which teams are available to play. Blocking someone applies to every feature, not just friends (AC-09, AC-11).

## Notes for the builder
- Add Flyway migrations for `venues` (name, city, address, activities, optional coordinates) and `team_availability`. Seed a small set of pilot venues only through a dev or test seed, not in production migrations.
- Add venues and teams to the existing unified search, keeping its rate limits.
- Put the block check in one shared service or query helper, and use it in every feature query. Do not copy the logic into each feature.
- Update `openapi.yaml` and add all new strings to `packages/i18n` in sq, mk and en.
- Mobile: add the venue search to the explore/search area, and team availability to the official team screen.
