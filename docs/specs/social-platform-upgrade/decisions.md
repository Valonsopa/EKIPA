# Decision log: Social and Competitive Platform upgrade

- **Status of every decision below: NOT APPROVED.** Recommended defaults are proposals from the product plan. Nothing here has been confirmed by the owner. Work that does not depend on a decision may proceed; work that does must use the default only as a configurable value and say so in its task report.
- **Where to approve:** reply in the session or edit the "Owner answer" column and commit it.

## Product decisions from the plan (section 10)

| # | Decision | Options | Recommended default (not approved) | Blocks | Owner answer |
|---|---|---|---|---|---|
| D1 | Looking to Play duration | Manual OFF only; automatic 2 h; choose 1, 2, 4 or 8 h | Choose 1, 2, 4 or 8 h, default 2 h, in configuration | T15 | _pending_ |
| D2 | Ranking model | XP only; competitive only; separate XP and Elo | Separate XP and Elo | T17 | _pending_ |
| D3 | Social feed scope | Profiles, friends, messages only; sports activity feed; full posts, stories, video | Build none of the feed now; keep it on the backlog | T20 and T21 "achievements" items | _pending_ |
| D4 | Profile photo requirement | Mandatory at sign-up; required before joining or creating a match; optional | Optional, encouraged through profile completion | T12, T13 | _pending_ |
| D5 | Geographic launch | North Macedonia only; North Macedonia, Albania and Kosovo with a worldwide catalog; worldwide now | North Macedonia, Albania and Kosovo first, catalog supports any country | T11 | _pending_ |

## Additional decisions the audit found (also not approved)

| # | Decision | Options | Recommended default (not approved) | Blocks | Owner answer |
|---|---|---|---|---|---|
| D6 | Bio length | 280 (server) or 500 (phone) | 280. The server column and API are the source of truth; existing longer text is kept, never truncated | T12 | _pending_ |
| D7 | Time-zone rule | Fixed `Europe/Skopje`; per-country zone; per-user zone | Store UTC everywhere; show times in the venue or match city's zone; define "day" and "week" for XP in the player's country zone | T11, T15, T17 | _pending_ |
| D8 | XP values | As proposed in the plan | +20 verified match, +10 organise a verified match, +30 competitive match, +50 finish a tournament, +15 for three different days in a week, 0 for no-shows and cancelled matches, revoke on confirmed fraud | T17 | _pending_ |
| D9 | Retention | How long to keep chat messages after a member leaves or deletes the account; how long to keep portraits | Placeholder only: documented, configurable, not enforced until approved | T13, T18 | _pending_ |
| D10 | Providers | Object storage, background removal, push (Expo, FCM, APNs) | Interfaces plus "unavailable" implementations; no provider wired in | T13, T20 | _pending_ |
| D11 | Match photographs | Owner-supplied licensed photos, or originals | Registry and fallback built first; assets approved by the owner before release | T10 | _pending_ |
| D12 | T16 delivery | One pass, or two passes (settings now, messaging and notification controls after T18/T20) | Two passes | T16 | _pending_ |

## Owner direction (2026-12-06)

The owner told the agent in chat: "do the task I gave you, do everything what says here" (the full T09 to T22 plan). The agent reads this as permission to build all tasks, **not** as an approval of each recommended default. Every default above stays marked "proposed"; each task names the defaults it used in its report, and values live in configuration so the owner can change them.

## Rules while decisions are open

1. A value taken from this table is a configuration default, named in code and docs as "proposed".
2. No task may mark an acceptance criterion done on the strength of an unapproved decision alone; the report says which defaults it used.
3. Approving a decision means editing this file and committing it; the task that was blocked then updates its spec.
