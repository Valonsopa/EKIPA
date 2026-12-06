# EKIPA specifications

This directory holds official feature specifications for EKIPA. Specifications translate the product source and roadmap into implementable slices; they do not by themselves prove implementation.

## Index

| Spec | Roadmap | Status | Implementation evidence |
|---|---|---|---|
| [Official teams](teams/official-teams.md) | Stage C, AC-02 through AC-05 | `implementing` | Runtime, contract, mobile, and H2 test evidence exists; acceptance evidence and PostgreSQL gate remain open |
| [Team creator license administration](team-creator-license-admin/team-creator-license-admin.md) | Stage C, official-team eligibility | `verified` | API, role authorization, revocation, audit, and H2 integration evidence; initial role bootstrap remains an operator gate |
| [Match time conflict prevention](match-time-conflicts/match-time-conflicts.md) | Stage C, match lifecycle | `implementing` | Transactional overlap validation and API integration coverage in progress; PostgreSQL concurrency remains a gate |
| [Social and competitive platform upgrade](social-platform-upgrade/social-platform-upgrade.md) | Upgrade tasks T09 to T22 | `proposed` | Audit, architecture gate (pending), decision log and test baseline written (T09); no feature code yet. Owner approval open |
| [Feature template](templates/feature-spec-template.md) | Reusable | `template` | None |
| [Architecture gate template](templates/architecture-gate-template.md) | Reusable | `template` | None |
| [Task decomposition template](templates/task-breakdown-template.md) | Reusable | `template` | None |

## Directory conventions

- `docs/specs/<feature>/` contains one feature's spec, decisions, and linked slices.
- `docs/specs/templates/` contains reusable authoring templates.
- ADRs remain in `docs/adr/` and require the accepted modular-monolith decision unless explicitly revised.
- Runtime implementation belongs under `services/api`, `apps/mobile`, `packages/contracts`, or `packages/i18n`.

## Naming rules

- Use lowercase kebab-case directory and file names.
- Use a stable feature ID such as `official-teams` and keep it consistent across specs, tasks, tests, migrations, and commits.
- Name acceptance criteria `AC-nn` exactly as defined in `docs/IMPLEMENTATION_STATUS.md`.
- Name API resources in OpenAPI with the existing `/v1/...` convention.
- Name Java packages by domain, for example `app.ekipa.api.team`.
- Name mobile files and components by feature rather than screen implementation.

## Status conventions

Use only these spec statuses:

- `proposed`: scope and acceptance criteria are written but not approved or implemented.
- `architecture-approved`: scope is approved and architectural decisions are recorded.
- `implementing`: work is in progress.
- `verified`: code and tests pass against the recorded acceptance criteria.
- `closed`: verified behavior is integrated and documented; use only after status/contract/CI evidence is complete.
- `blocked`: work is paused by a listed dependency, credential, legal gate, or unresolved decision.

An implemented spec must still update `docs/IMPLEMENTATION_STATUS.md` and the relevant acceptance-criterion checkbox only after corresponding code and tests exist.
