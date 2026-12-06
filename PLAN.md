# EKIPA — Plan to launch

## The idea

EKIPA is an app for sports and esports players in North Macedonia, in Albanian, Macedonian and English. People find other players, make friends, organise casual matches, join teams and, later, play in tournaments. A good part is already built: sign-in, profiles, friends, "Looking to Play" posts, search, casual matches, squads, official teams and an admin console for team-creator licenses. This plan finishes the product as the specification describes it (`docs/EKIPA_Specifikimi_i_Plote_i_Produktit_dhe_Implementimit.docx`, tracked in `docs/IMPLEMENTATION_STATUS.md`), so it can go to real users.

The first target is a **pilot launch**. Outside services (email, SMS, Steam, FACEIT, push notifications, app stores, hosting) are built behind a clear "not available" switch until you provide the accounts and keys. Nothing is faked. Identity checks (ID or face) stay switched off until the legal review is done.

## Tech stack (kept as it is)

- **Server (`services/api`)**: Java 21, Spring Boot 3, PostgreSQL, Flyway migrations. It already exists, has about 54 integration tests, and is well suited to strict rules such as rankings, brackets and permissions.
- **Phone app (`apps/mobile`)**: Expo / React Native, React 19, TypeScript. One codebase for Android and iPhone.
- **Admin website (`apps/admin`)**: Next.js and TypeScript.
- **Shared parts**: `packages/contracts/openapi.yaml` (the request contract) and `packages/i18n` (translations), tied together with Node.js 24 npm workspaces.
- **Tooling**: Docker Compose for the local database, GitHub Actions for CI. New tests use **Jest** for the phone app and admin site. Real-PostgreSQL tests use **Testcontainers**, which needs Docker.

Why keep it: it works, it is tested, and starting again would throw away months of finished features.

**One command runs every automatic check:** `npm test` from the main folder. It installs packages, then type-checks, then runs the phone-app and admin tests, then runs the server tests (`mvn -B -f services/api/pom.xml verify`).

## Milestones, in order

0. **Cleaner foundation (T00).** One `npm test` command, first phone-app and admin tests, the duplicated paragraph in the status file removed, and CI running the same command.
   *You can:* run `npm test` and see everything pass.
1. **Finish Stage A: email, phone codes, three languages (T01).** Real email sending behind a switch, SMS one-time codes prepared behind a switch, and every screen, error and notification translated (AC-24).
   *You can:* switch the app language between Albanian, Macedonian and English and see every screen change.
2. **Discovery and social (T02).** Venue search, team availability, and blocking that applies everywhere (AC-09, AC-11).
   *You can:* search for venues and teams in the app, and confirm that a blocked person disappears from everything.
3. **Team matches and check-in (T03).** Team-vs-team matches, QR or referee check-in, no-show reports (AC-18), and tests on a real PostgreSQL database (AC-02, AC-07).
   *You can:* run a full team match from creation to check-in.
4. **Competition (T04).** Verified results that change ratings exactly once, disputes, seasons, tournaments with group and knockout brackets, and assigned referees (AC-14 to AC-17).
   *You can:* create a tournament and watch the bracket and standings update as results come in.
5. **Esports and identity (T05).** Steam sign-in linking through Steam's official method, FACEIT stats shown as "unavailable" when there is no data, and identity checks kept switched off (AC-21 to AC-23).
   *You can:* link a Steam account in the app.
6. **Safety and privacy (T06).** Reports with review and appeal, a moderation queue in the admin site, and account deletion (AC-19, AC-25).
   *You can:* report a user in the app and handle the report as an admin.
7. **Full admin panel and monitoring (T07).** User, content and match management, plus logs and health dashboards.
   *You can:* manage the platform from the admin site and see whether the server is healthy.
8. **Launch readiness (T08).** Security review, deployment setup (Docker plus managed PostgreSQL), signed Android and iPhone build setup, runbooks and pilot acceptance tests.
   *You get:* an installable app connected to a live server, once your accounts and keys are in.

After each milestone you get a short summary, and work continues unless you object.

## Social and competitive upgrade (T09 to T22)

A second plan, `EKIPA_Social_Competitive_Upgrade_Plan`, extends the finished pilot into a social network for players and teams without changing the look of the app. The audit, spec, architecture gate, decision log, dependency graph and test baseline are in `docs/specs/social-platform-upgrade/`. The tasks are `tasks/T09.md` to `tasks/T22.md`. Order: T09 first; then T10 and T11; then T12 to T14; then T15 to T17; then messaging and notifications T18 to T20; then teams T21 and the release gate T22. Five product decisions and seven more found by the audit are **not approved yet** (`docs/specs/social-platform-upgrade/decisions.md`).
