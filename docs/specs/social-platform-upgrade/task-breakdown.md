# Task breakdown: Social and Competitive Platform upgrade

- **Feature ID:** `social-platform-upgrade`
- **Spec:** `docs/specs/social-platform-upgrade/social-platform-upgrade.md`
- **Status:** `proposed`
- **Task files:** `tasks/T09.md` to `tasks/T22.md` (already registered in the Agent Relay workflow; T00 to T08 are untouched).

The edges below are the agent's reading of the task texts. The plan gives no explicit graph. Solid arrows are hard dependencies; "soft" means the later task can start and add the rest when the earlier one lands.

## Dependency graph

```mermaid
graph TD
  T09[T09 audit, spec, baseline] --> T10[T10 sport photos]
  T09 --> T11[T11 geography]
  T09 --> T15[T15 Ready to Play toggle]
  T11 --> T12[T12 profiles and completion]
  T12 --> T13[T13 portraits]
  T11 --> T14[T14 public profiles]
  T12 --> T14
  T13 -.soft.-> T14
  T14 -.soft.-> T15
  T12 --> T16[T16 settings]
  T14 --> T16
  T11 --> T17[T17 XP and leaderboards]
  T14 --> T17
  T14 --> T18[T18 messaging backend]
  T16 --> T18
  T18 --> T19[T19 messaging on phone]
  T13 --> T19
  T14 --> T19
  T18 --> T20[T20 notifications and push]
  T19 --> T20
  T15 --> T20
  T16 --> T20
  T11 --> T21[T21 team wizard and profile]
  T13 --> T21
  T14 --> T21
  T19 -.soft: team chat.-> T21
  T10 --> T22[T22 release gate]
  T17 --> T22
  T20 --> T22
  T21 --> T22
```

## Order

1. **T09** (this task). Nothing changes application code before it is approved.
2. **T10** and **T11** in parallel (independent files). T15's toggle can also start here.
3. **T12**, then **T13** and **T14** (T14 shows initials until portraits land).
4. **T16** (first pass) and **T17** in parallel with T15's badges.
5. **T18**, then **T19**, then **T20**.
6. **T21** (wizard after T11 and T14; chat after T19).
7. **T22** last.

Coordinate migrations, `openapi.yaml`, shared permission helpers and `packages/i18n/src/index.ts`: tasks that touch them should not run at the same time.

## Tasks

| ID | Track | Task | Depends on | Acceptance evidence | Blocked by (outside code) |
|---|---|---|---|---|---|
| T09 | Spec | Audit, spec, gate, decisions, graph, baseline | None | This directory; [baseline.md](baseline.md); owner approval (HUMAN) | Owner approval |
| T10 | Mobile | Sport image registry in `MatchRow` and Home ticket | T09 | Right image per sport, fallback, layout unchanged, accessibility tests | D11 licensed photos |
| T11 | Backend, mobile | Country and city catalog, migrate legacy cities | T09 | PostgreSQL migration test, device check | D5, Docker for PostgreSQL |
| T12 | Backend, mobile | Profile fields, completion, one bio limit | T09, T11 | Round-trip and completion tests, privacy tests | D4, D6 |
| T13 | Media | Portrait upload, background removal, fallbacks | T09, T12 | Fake-provider tests; real-device check (HUMAN) | D9, D10 provider and budget |
| T14 | Backend, mobile | Public profile, social actions, search to profile | T09, T11, T12 (T13 soft) | Visibility matrix test; search to friend flow | None |
| T15 | Backend, mobile | Home toggle over availability, friends ready | T09 (T14 soft) | Server-authoritative ON/OFF, expiry, reduced-motion tests | D1, D7 |
| T16 | Backend, mobile | Settings center, two passes | T09, T12, T14 (T18, T20 for last controls) | Persistence and rollback tests; no fake controls | D12, legal text |
| T17 | Backend, mobile, admin | XP events, leaderboard scopes, reversal | T09, T11, T14 | Concurrency test on PostgreSQL; scoped privacy | D2, D7, D8 |
| T18 | Backend | Messaging tables, REST, WebSocket, authorization | T09, T14, T16 | Authorization matrix on PostgreSQL | D9 |
| T19 | Mobile | Inbox, conversation screen, entry points | T18, T13, T14 | End-to-end chats; two-device check (HUMAN) | None |
| T20 | Backend, mobile | Notification centre and push abstraction | T18, T19, T15, T16 | Persistence, preferences, deep links; real push (HUMAN) | D3, D10 credentials, device |
| T21 | Backend, mobile | Team wizard and richer team profile | T11, T13, T14 (T19 for chat) | Wizard validation; eligibility and tournament regression | D3 achievements |
| T22 | Release | Integration flows, audits, device matrix, checklist | All | Full evidence; blockers listed | Everything external |

Each task also owns its contract, migration, i18n (sq, mk, en), security and privacy review, tests, and a dated line in `docs/IMPLEMENTATION_STATUS.md` written only after evidence exists.

## Definition of done (per task)

- [ ] Spec section updated and decisions it uses named
- [ ] `openapi.yaml` updated and parsed
- [ ] Migration added (next free version) and tested on PostgreSQL where the rule is a constraint or a race
- [ ] Backend tests pass
- [ ] Mobile and admin tests and type check pass
- [ ] Strings in sq, mk and en
- [ ] Security and privacy review recorded (authorization, blocks, deletion list)
- [ ] Root `npm test` run in the same session that ticks the AUTO gate
- [ ] HUMAN gates left open until a person verifies
